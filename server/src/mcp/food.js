import { randomUUID } from 'node:crypto'
import { clientOrigin } from '../config.js'
import { limited, menuRead } from '../services/menuReads.js'
import { readWithHistory } from '../services/savedMenus.js'
import { readFoodResult, readMenuPage } from './results.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { auth } from '@modelcontextprotocol/sdk/client/auth.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const serverUrl = new URL('https://mcp.swiggy.com/food')
const redirectUrl = clientOrigin + '/api/swiggy/callback'


function provider(session) {
  return {
    redirectUrl,
    clientMetadata: {
      client_name: 'Swiggy Fit',
      redirect_uris: [redirectUrl],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools',
    },
    clientInformation: () => session.registration,
    saveClientInformation: info => { session.registration = info },
    state: () => session.state,
    tokens: () => session.tokens,
    saveTokens: tokens => { session.tokens = tokens },
    saveCodeVerifier: value => { session.verifier = value },
    codeVerifier: () => session.verifier,
    redirectToAuthorization(url) {
      if (url.origin !== serverUrl.origin) throw new Error('Unexpected OAuth host')
      session.redirect = url.href
    },
  }
}

export async function begin(session) {
  session.state = randomUUID()
  session.started = Date.now()
  await auth(provider(session), { serverUrl })
  if (!session.redirect) throw new Error('Missing redirect')
  return session.redirect
}

export async function finish(session, authorizationCode) {
  const result = await auth(provider(session), { serverUrl, authorizationCode })
  if (result !== 'AUTHORIZED' || !session.tokens) throw new Error('Authorization incomplete')
}

const connections = new Map()

export function closeFood(id) {
  const entry = connections.get(id)
  if (!entry) return
  clearTimeout(entry.timer)
  connections.delete(id)
  entry.client.close().catch(()=>{})
}

function acquire(session) {
  const id = session.id
  const previous = connections.get(id)
  if (previous && previous.auth.tokens?.access_token === session.tokens?.access_token) {
    clearTimeout(previous.timer)
    previous.users++
    return previous
  }
  if (previous && !previous.users) closeFood(id)
  const client = new Client({ name: 'swiggy-fit', version: '1.0.0' })
  const auth = {registration:session.registration,tokens:session.tokens}
  const entry = {client,auth,users:1}
  const transport = new StreamableHTTPClientTransport(serverUrl, { authProvider: provider(auth),
    fetch: async (url, init) => {
      const response = await fetch(url,init)
      if (response.status === 429) {
        limited(id,response.headers.get('retry-after'))
        entry.limitedAt = new URL(url).pathname.includes('token') ? 'authorization' :
          typeof init?.body === 'string' && init.body.includes('"tools/call"') ? 'tool' : 'connection'
      }
      return response
    },
  })
  connections.set(id,entry)
  entry.ready = client.connect(transport)
  return entry
}

// Lazily share the authenticated connection across Home, Discover and checkout.
export async function withFood(session, run, options, reads) {
  let connection
  try {
    const live = async (name, args) => {
      connection ??= acquire(session)
      const {client} = connection
      await connection.ready
      if (!['get_addresses', 'search_menu', 'get_food_cart', 'update_food_cart', 'flush_food_cart', 'place_food_order',
        'get_food_orders','get_food_order_details','track_food_order','get_food_delivery_status',
        'get_payment_options', 'check_payment_status', 'confirm_order'].includes(name)) throw new Error('Unsupported tool')
      if (name === 'update_food_cart') {
        const schema = (await client.listTools()).tools.find(t => t.name === name)?.inputSchema
        const fields = schema?.properties?.cartItems?.items?.properties
        const key = ['menuItemId','menu_item_id','itemId','id'].find(k => fields?.[k])
        if (!key || !fields.quantity) throw new Error('Unknown cart schema')
        args = { ...args, cartItems: args.cartItems.map(item => {
          const row = { [key]: item.id, quantity: item.quantity }
          for (const field of ['variants','variantsV2','addons']) {
            if (!item[field]) continue
            if (!fields[field]) throw new Error('Unsupported modifier')
            const props = fields[field].items?.properties ?? {}
            const group = props.groupId ? 'groupId' : 'group_id'
            const keys = field === 'addons' ? ['addon_id','addonId','id','choiceId'] : ['variation_id','variationId','id']
            const option = keys.find(k => props[k]) ?? keys[0]
            row[field] = item[field].map(c => ({ [group]: c.group, [option]: c.id,
              ...(field === 'addons' && props.quantity ? {quantity:c.quantity ?? 1} : {}) }))
          }
          return row
        }) }
      }
      const result = await client.callTool({ name, arguments: args }, undefined, options)
      if (!['get_addresses','search_menu'].includes(name)) {
        const structured = result.structuredContent
        const contentText = result.content?.find(c => c.type === 'text')?.text
        let payload = structured && Object.keys(structured).length ? structured : null
        if (!payload && contentText) {
          try { payload = JSON.parse(contentText) } catch { /* MCP content may be a human-readable status. */ }
        }
        if (name === 'get_food_cart' && !result.isError && !payload?.error && payload?.success !== false) {
          if (isEmptyCartNotice(payload,result.content))
            return {addressId:payload?.addressId,data:{items:[],item_count:0}}
          // Keep address and payment fields alongside data, even on success envelopes.
          if (payload && payload.successful !== false && !payload.data?.error &&
              payload.data?.success !== false && payload.data?.successful !== false) return payload
          throw Object.assign(new Error('Cart unavailable'),{code:'INVALID_RESULT'})
        }
        if (result.isError || !payload || payload.error || payload.success === false) {
          throw Object.assign(new Error('Swiggy tool response unavailable'), { code: result.isError || payload?.error ? 'TOOL_FAILED' : 'INVALID_RESULT' })
        }
        if(name==='place_food_order' && payload.data && typeof payload.data==='object'){
          const {data,...outer}=payload
          for(const key of ['orderId','paasId','addressId','cartId']){
            if(outer[key]!=null && data[key]!=null && String(outer[key])!==String(data[key]))
              throw Object.assign(new Error('Conflicting placement fields'),{code:'PLACEMENT_CONFLICT'})
          }
          return {...outer,...data}
        }
        if(name==='get_food_order_details' || name==='track_food_order')
          return payload.order || payload.orders ? payload : payload.data ?? payload
        return payload.success === true ? payload.data : payload
      }
      return name === 'get_addresses' ? readFoodResult(result, 'addresses') : readMenuPage(result, args.offset)
    }
    return await run((name,args) => reads && ['get_addresses','search_menu'].includes(name)
      ? readWithHistory(session,name,args,()=>menuRead(reads.id,name,args,()=>live(name,args),reads.force))
      : live(name,args))
  } catch (error) {
    if (connection?.limitedAt) error.limitedAt = connection.limitedAt
    if (connection) connection.failed = true
    throw error
  } finally {
    if (connection) {
      session.tokens = connection.auth.tokens
      session.registration = connection.auth.registration
      if (--connection.users === 0) {
        if (connections.get(session.id) !== connection) await connection.client.close().catch(()=>{})
        else if (connection.failed) closeFood(session.id)
        else connection.timer = setTimeout(()=>closeFood(session.id),120000).unref()
      }
    }
  }
}

export function food(session, name, args) {
  return withFood(session, call => call(name, args),undefined,{id:session.id})
}

export function isEmptyCartNotice(payload,content) {
  const message=content?.some(c=>c.type==='text' && /^\s*(?:swiggy(?: food)? )?cart is empty[.!]?\s*$/i.test(c.text))
  const envelope=payload?.successful === true && payload.statusCode === 0 && payload.statusMessage === 'CART' &&
    payload.data === null && !payload.items?.length && !payload.item_count && !payload.cart_id
  return Boolean((payload == null && message) || (envelope && content?.some(c=>c.type==='text' && /\bcart is empty\b/i.test(c.text))))
}


