import { randomUUID } from 'node:crypto'
import { withFood } from '../mcp/food.js'
import { methodsFor, startPayment, checkPayment, publicPayment } from './upi.js'
import { resolveVariants, resolveExtras, extraGroups } from '../../../client/src/utils/options.js'

const reviews = new Map()
const replacements = new Map()

// Consent covers the items being removed. ETA, fees and display ordering
// can change independently. The new bill is checked separately at checkout.
function replacementLine(row) {
  const choices=[...(row.variants ?? []),...(row.variantsV2 ?? [])]
  const options=(list,addon)=>list.map(c=>{
    const id=addon ? c.addon_id ?? c.addonId ?? c.id : c.variation_id ?? c.variationId ?? c.id
    return JSON.stringify([String(c.group_id ?? c.groupId ?? ''),String(id ?? c.name),c.quantity ?? 1])
  }).sort()
  return JSON.stringify([String(row.menu_item_id),row.quantity,options(choices,false),options(row.addons ?? [],true)])
}

function cartSnapshot(raw,choice,quantity) {
  let cart=raw
  for(let depth=0;depth<4 && cart;depth++){
    if(cart.error || cart.success===false || cart.successful===false ||
      (cart.statusCode!=null && cart.statusCode!==0)) return null
    if(!cart.data || cart.items!=null || cart.item_count!=null) break
    cart=cart.data
  }
  if(!cart || cartState(cart)!=='filled' ||
      !cart.items.every(r=>r?.name && r.menu_item_id!=null && Number.isInteger(r.quantity) && r.quantity>0)) return null
  const items=cart.items.map(r=>({name:r.name,quantity:r.quantity,
    choices:[...(r.variants ?? []),...(r.variantsV2 ?? []),...(r.addons ?? [])]
      .map(c=>c.name && (c.quantity>1 ? c.quantity+' × '+c.name : c.name)).filter(Boolean)}))
  // The old cart's quote ID and delivery context aren't part of the removal
  // preview. Bind the new destination separately and verify it after the write.
  const restaurant=cart.restaurant?.name
  if (!restaurant && cart.restaurant?.id==null) return null
  const identity={
    selection:JSON.stringify([choice.selection,choice.addressId,choice.restaurantId,choice.id,quantity,
      (choice.variants ?? []).map(c=>JSON.stringify([c.group,c.id])).sort()]),
    restaurant:String(cart.restaurant?.id ?? restaurant.trim().toLowerCase()),
    contents:JSON.stringify(cart.items.map(replacementLine).sort()),
  }
  return {identity,items,restaurant}
}
const busy = new Set()

export function rememberMeals(session, addressId, meals) {
  const choices = []
  const label=session.delivery?.addresses?.find(a=>a.id===addressId)?.label
  for (const meal of meals) {
    if (meal.savedOnly || !meal.id || !meal.restaurantId || (meal.customizable && !meal.options) ||
        meal.available === false || !meal.priceInr) continue
    meal.selection = randomUUID()
    meal.deliveryLabel = label
    choices.push({ selection: meal.selection, options:meal.options, id: meal.id, restaurantId: meal.restaurantId,
      restaurant: meal.restaurant, price: meal.priceInr, addressId, expires: Date.now() + 900000 })
  }
  session.choices = [...(session.choices ?? []), ...choices].slice(-150)
}

function same(rows = [], expected = []) {
  if (!Array.isArray(rows) || rows.length !== expected.length) return false
  const keys = new Set(rows.map(r => JSON.stringify([String(r.group_id ?? r.groupId),
    String(r.variation_id ?? r.variationId ?? r.addon_id ?? r.addonId ?? r.id)])))
  return rows.every(r => r.quantity == null || r.quantity === 1) &&
    expected.every(c => keys.has(JSON.stringify([c.group,c.id])))
}

function cartItemInput(row) {
  const out={id:String(row.menu_item_id),quantity:row.quantity}
  for(const [field,rows] of [['variants',row.variants],['variantsV2',row.variantsV2],['addons',row.addons]]) {
    if(!rows?.length) continue
    out[field]=rows.map(c=>({group:String(c.group_id ?? c.groupId),
      id:String(field==='addons' ? c.addon_id ?? c.addonId ?? c.id : c.variation_id ?? c.variationId ?? c.id),
      ...(c.name ? {name:c.name} : {}),...(Number.isFinite(c.price) ? {price:c.price} : {}),
      ...(field==='addons' && c.quantity ? {quantity:c.quantity} : {})}))
  }
  return out
}

const sameOrder = (before,now) => before.address===now.address &&
  before.restaurantId===now.restaurantId &&
  JSON.stringify(before.lines)===JSON.stringify(now.lines) &&
  before.restaurant===now.restaurant && before.name===now.name && before.quantity===now.quantity &&
  ['subtotal','delivery','taxes','total'].every(key=>before[key]===now[key]) &&
  JSON.stringify(before.variants.map(c=>[c.group,c.id]).sort())===JSON.stringify(now.variants.map(c=>[c.group,c.id]).sort()) &&
  JSON.stringify(before.addons.map(c=>[c.group,c.id]).sort())===JSON.stringify(now.addons.map(c=>[c.group,c.id]).sort())

// Saved address IDs can carry a suffix which the Food cart omits.
export function matchesAddress(saved,returned) {
  if (returned == null || !saved) return false
  const id=String(returned)
  return id===saved || (/^\d+$/.test(id) && saved.startsWith(id+'__'))
}

function cartState(cart) {
  const count=cart.item_count
  const rows=cart.items
  const notice=/^(empty|empty_cart|cart_empty|cart is empty)$/i.test(cart.result)
  if (rows != null && !Array.isArray(rows)) return 'unknown'
  if (rows?.length) return notice || count===0 ? 'unknown' : 'filled'
  if ((count != null && count!==0) || cart.pricing?.to_pay>0) return 'unknown'
  return notice || count===0 || Array.isArray(rows) ? 'empty' : 'unknown'
}

function verifiedCart(raw, savedId, addresses, hasMore) {
  const reject=code=>{throw Object.assign(new Error('Cart verification failed'),{code})}
  const ids=[]
  let view={}
  let cart=raw
  for(let depth=0;depth<4 && cart;depth++){
    if(cart.error || cart.success===false || cart.successful===false ||
        (cart.statusCode!=null && cart.statusCode!==0)) reject('TOOL_FAILED')
    for(const value of [cart.addressId,cart.address_id]){
      if(value!=null && String(value).trim()) ids.push(String(value).trim())
    }
    const {data,...fields}=cart
    view={...view,...fields}
    if (!data || cart.items!=null || cart.item_count!=null) break
    cart=data
  }
  const state=cart && cartState(cart)
  if (!state || state==='unknown') reject('INVALID_RESULT')
  // An empty cart has no bill. Start it at the selected saved address and
  // independently verify the populated cart after update, before payment.
  if(state==='empty') return {addressId:savedId,data:{items:[],item_count:0}}
  if (!ids.length) reject('CART_ADDRESS_MISSING')
  // An exact saved ID can disambiguate a shorter numeric alias in another layer.
  const exact=addresses.filter(a=>ids.includes(String(a.id)))
  const matches=addresses.filter(a=>ids.every(value=>matchesAddress(String(a.id),value)))
  const resolved=matches.length===1 && exact.length<=1 && (!hasMore ||
    (exact.length===1 && exact[0]===matches[0])) ? matches[0] : null
  if (!ids.every(value=>matchesAddress(savedId,value))) {
    const alternate=resolved
    throw Object.assign(new Error('Cart address conflict'),{
      code:'CART_ADDRESS_MISMATCH',
      cartAddress:alternate ? {id:String(alternate.id),label:alternate.addressTag || alternate.addressCategory || alternate.addressLine} : null,
    })
  }
  if(!resolved || String(resolved.id)!==savedId || exact.length>1)
    reject('CART_ADDRESS_AMBIGUOUS')
  return {...view,addressId:ids.includes(savedId) ? savedId : ids.at(-1),data:cart}
}

export function summarize(raw, choice, address, quantity) {
  const view = raw.addressId ? raw : raw.data?.addressId ? raw.data : raw
  const cart = view.data ?? view
  const matchingItems = (cart.items ?? []).filter(row=>String(row.menu_item_id)===choice.id)
  const item = matchingItems[0]
  const p = cart.pricing
  const rows = item?.variants ?? item?.variantsV2 ?? []
  let variants = choice.variants ?? []
  if (!variants.length && !choice.options?.groups?.length && Array.isArray(rows) && rows.length &&
      rows.every(r=>r.price===0 && r.name && r.group_id!=null && r.variation_id!=null)) {
    variants = rows.map(r=>({group:String(r.group_id),id:String(r.variation_id),name:r.name,price:0,automatic:true}))
  }
  const restaurantId=cart.restaurant?.id
  const restaurantName=String(cart.restaurant?.name ?? '').trim().toLocaleLowerCase()
  const restaurantMatches=restaurantId != null ? String(restaurantId)===choice.restaurantId :
    Boolean(restaurantName && restaurantName===String(choice.restaurant ?? '').trim().toLocaleLowerCase())
  if (!matchesAddress(choice.addressId,view.addressId) || !restaurantMatches || matchingItems.length !== 1 ||
      item.quantity !== quantity ||
      cart.items.some(row=>row.menu_item_id==null || !Number.isInteger(row.quantity) || row.quantity<1 ||
        row.in_stock===false || row.in_stock===0 || row.modifier_issue) ||
      !same(item.addons,choice.addons) || !same(rows,variants) ||
      cart.modifier_issue || view.modifier_issue || item.modifier_issue ||
      !p || ![p.item_total,p.delivery_charge,p.taxes_and_charges,p.to_pay].every(Number.isFinite) ||
      p.to_pay <= 0) return null
  const itemAmount=item.subtotal ?? item.total ?? (cart.items.length===1 ? p.item_total : undefined)
  const divisor = choice.divisor ?? [1,100].find(d => choice.price > 0 && Number.isFinite(itemAmount) &&
    Math.abs(itemAmount / d - choice.price * quantity) < 0.005)
  if (!divisor) return null
  choice.divisor = divisor
  const money = n => (n / divisor).toFixed(2)
  const methods = view.availablePaymentMethods ?? []
  const cash = methods.find(m => typeof m === 'string' && /^(cash|cod|cash on delivery)$/i.test(m))
  const groups = extraGroups(item.valid_addons ?? [], divisor, choice.options?.limits)
  const ready = (!choice.options?.extras || Array.isArray(item.valid_addons)) &&
    groups.every(g => {
      const count = (choice.addons ?? []).filter(c => c.group === g.id).length
      return count >= g.min && (!g.max || count <= g.max)
    })
  return { cartId: cart.cart_id, addressId:String(view.addressId), address, restaurant: cart.restaurant?.name || choice.restaurant,
    restaurantId:String(restaurantId ?? choice.restaurantId),lines:cart.items.map(replacementLine).sort(),
    groups, ready, upi:methodsFor(view), variants, addons:choice.addons ?? [],
    items:cart.items.map(row=>({name:String(row.name ?? 'Food item'),quantity:row.quantity,
      choices:[...(row.variants ?? row.variantsV2 ?? []),...(row.addons ?? [])].map(c=>String(c.name ?? '')).filter(Boolean)})),
    name: item.name, quantity, subtotal: money(p.item_total), delivery: money(p.delivery_charge),
    taxes: money(p.taxes_and_charges), total: money(p.to_pay), methods, cash }
}

export async function checkout(req, res, next, connect = withFood) {
  const { action, selection, token } = req.body ?? {}
  const opening=action==='open'
  const context=req.session.cartContext
  const quantity=opening ? context?.quantity : req.body?.quantity
  const key = req.sessionID
  const fail = message => res.status(409).json({ message })
  if (busy.has(key)) return fail('Another cart request is in progress.')
  const payment = req.session.payment
  if(action==='stopPayment'){
    if(!payment || !req.body.orderId || String(payment.context.orderId)!==String(req.body.orderId))
      return fail('The payment attempt changed. Check the current status.')
    if(payment.state==='pending'){
      payment.stopped=true
      payment.link=null
      reviews.delete(key)
    }
    return res.json({payment:publicPayment(payment)})
  }
  if(action==='dismissUnconfirmed'){
    if(payment?.state!=='uncertain' || payment.paasId || req.body.checkedOrders!==true ||
        String(req.body.orderId ?? '')!==String(payment.context.orderId ?? ''))
      return fail('Payment status changed. Check the latest payment before continuing.')
    req.session.previousPayment={orderId:payment.context.orderId,total:payment.total,state:'unverified'}
    delete req.session.payment
    return res.json({dismissed:true})
  }
  if(opening && payment?.state==='pending' && Date.now()>=payment.next){
    busy.add(key)
    try{
      await connect(req.session,call=>checkPayment(payment,call),{timeout:9000})
      if(payment.state==='confirmed'){
        if(context?.paymentOrderId===payment.context.orderId) delete req.session.cartContext
        return res.json({payment:publicPayment(payment)})
      }
    }catch{
      return fail('Payment status unavailable. Check the earlier UPI attempt on Home before ordering.')
    }finally{busy.delete(key)}
  }
  const unresolved=['pending','uncertain'].includes(payment?.state)
  if(unresolved && action==='confirm')
    return fail('Review the previous UPI payment before placing another order.')
  if(payment?.state==='pending' && !payment.stopped && Date.now()<payment.until && ['add','replace','extras'].includes(action))
    return fail('A UPI payment is pending. Check its status before changing the cart.')
  if (action === 'payment') {
    if (!payment) return fail('No payment in this session. Check Swiggy Orders before paying again.')
    busy.add(key)
    try {
      if (payment.state === 'pending' && Date.now() >= payment.next) {
        await connect(req.session,call => checkPayment(payment,call),{timeout:9000})
        if(payment.state==='confirmed' && context?.paymentOrderId===payment.context.orderId)
          delete req.session.cartContext
      }
      return res.json({payment:publicPayment(payment)})
    } catch {
      if (payment.state === 'uncertain') return res.json({payment:publicPayment(payment)})
      return fail('Payment status unavailable. Check again before making another payment.')
    } finally { busy.delete(key) }
  }
  const review = reviews.get(key)
  const placing = action === 'confirm'
  const method = req.body?.method ?? 'cash'
  const upi = review?.summary.upi.find(m => m.key === method)
  const applying = action === 'extras'
  if(opening && !context) return res.json({preview:{items:[],message:'No meal linked to this session. Open your dish and choose Review cart.'}})
  const choice = structuredClone(opening ? context.choice : placing || applying ? review?.choice : req.session.choices?.find(c => c.selection === selection))
  if(opening && req.body.addressId){
    if(!context.addresses?.includes(req.body.addressId)) return fail('Refresh the cart to choose a saved address.')
    choice.addressId=req.body.addressId
  }
  if (!choice || !Number.isInteger(quantity) || quantity < 1 || quantity > 10 ||
      (placing || applying ? !token || token !== review.token || review.summary.quantity !== quantity ||
        (placing && (!(method === 'cash' ? review.summary.cash : upi) || !review.summary.ready)) ||
        review.expires < Date.now() : !opening && (!['add','replace','review'].includes(action) || choice.expires < Date.now())) ||
      (action==='replace' && req.body?.replaceConfirmed!==true)) {
    return fail('Open the meal again and review your cart.')
  }
  if (choice.options && !placing && !applying && !opening) {
    const result = resolveVariants(choice.options, req.body.variants ?? [], choice.price)
    if (!result) return fail('Select a valid option in each group.')
    choice.variants = result.selected
    choice.price = result.amount
    const last = req.session.lastCustomization
    if (action === 'review' && last?.selection === selection &&
        JSON.stringify(last.variants) === JSON.stringify(choice.variants)) {
      choice.addons = last.addons
      choice.divisor = last.divisor
    }
  }
  busy.add(key)
  reviews.delete(key)
  const pending=replacements.get(key)
  if(action==='replace' && pending?.token===token) replacements.delete(key)
  function offerReplacement(raw,message,cartAddress) {
    const snapshot=cartSnapshot(raw,choice,quantity)
    if(!snapshot) return fail(message)
    const ticket={identity:snapshot.identity,token:randomUUID(),expires:Date.now()+120000}
    replacements.set(key,ticket)
    setTimeout(()=>{if(replacements.get(key)===ticket) replacements.delete(key)},120000).unref()
    return res.status(409).json({message,cartAddress,replacement:{
      token:ticket.token,restaurant:snapshot.restaurant,items:snapshot.items,
    }})
  }
  let mutation = false
  let placement
  let stage = 'addresses'
  try {
    await connect(req.session, async call => {
      const { addressId, restaurantId, id } = choice
      if (!opening && !placing && !applying && action!=='review' && req.session.selectedAddressId && req.session.selectedAddressId!==addressId)
        return fail('Your delivery selection changed. Open this dish again from Discover for the new address.')
      const {addresses,hasMore} = await call('get_addresses', {explicitAddressId:addressId})
      const saved = addresses.find(a => String(a.id) === addressId)
      if (!saved?.addressLine) return fail('Delivery address unavailable. Select an address again.')
      const rememberCart=()=>{
        req.session.cartContext={choice:structuredClone(choice),quantity,addresses:addresses.map(a=>String(a.id))}
      }
      function preview(result,message,alternate){
        const snapshot=cartSnapshot(result,choice,quantity)
        rememberCart()
        return res.json({preview:{items:snapshot?.items ?? [],restaurant:snapshot?.restaurant,message,
          selected:addressId,alternate:alternate?.id,
          addresses:addresses.map(a=>({id:String(a.id),label:a.addressLine || a.addressTag}))}})
      }
      let initialCart
      const read = async (initial=false) => {
        stage = 'cart'
        const result=await call('get_food_cart', { addressId })
        if(initial) initialCart=result
        if(initial && action==='replace'){
          const snapshot=cartSnapshot(result,choice,quantity)
          const valid=pending && pending.expires>Date.now() && pending.token===token
          if(!snapshot){
            const current=verifiedCart(result,addressId,addresses,hasMore)
            if(cartState(current.data)==='empty'){
              fail('Your cart is now empty. Tap Add to Swiggy cart to add this dish.')
            } else fail('Swiggy did not provide enough item details to clear the cart safely. Nothing was cleared.')
            return null
          }
          const changed=valid && Object.keys(snapshot.identity).find(field=>
            pending.identity[field]!==snapshot.identity[field])
          if(!valid || changed){
            const reason=valid ? {
              selection:'The new dish, destination, quantity or options changed.',
              restaurant:'The restaurant in your current cart changed.',
              contents:'The current cart has different items, quantities or customizations.',
            }[changed] : 'Your previous confirmation expired or was replaced.'
            offerReplacement(result,reason+' Nothing was cleared. Review the current items below and confirm again.')
            return null
          }
          stage='clear cart'
          mutation=true
          await call('flush_food_cart',{})
          const cleared=await read()
          if(cartState(cleared.data)!=='empty'){
            fail('Swiggy did not confirm an empty cart. No new dish was added.')
            return null
          }
          return cleared
        }
        try {
          return verifiedCart(result,addressId,addresses,hasMore)
        } catch(error) {
          if(error.code?.startsWith?.('CART_ADDRESS_') && (opening || action==='review' || mutation || placing || applying)){
            console.warn('Cart address verification',error.code,{stage,hasMore:Boolean(hasMore),alternate:Boolean(error.cartAddress)})
            const message=error.cartAddress
              ? 'Your cart is linked to a different saved address. Check it below before requesting a new bill.'
              : error.code==='CART_ADDRESS_MISSING'
                ? 'Swiggy returned the items without a delivery address. Refresh the bill or check the cart address in Swiggy.'
                : error.code==='CART_ADDRESS_AMBIGUOUS'
                  ? 'Swiggy returned an incomplete address ID. Confirm your delivery address in Swiggy, then refresh the bill.'
                  : 'The cart address could not be matched to your saved addresses. Check the cart in Swiggy before refreshing.'
            preview(result,message,error.cartAddress)
            return null
          }
          if(initial && action==='add' && error.code==='CART_ADDRESS_MISMATCH'){
            offerReplacement(result,'Swiggy reports an existing cart whose address does not match this meal. Nothing was changed.',error.cartAddress)
            return null
          }
          throw error
        }
      }
      let raw = await read(true)
      if(!raw) return
      if ((opening || action==='review') && cartState(raw.data)==='empty'){
        delete req.session.cartContext
        return res.json({preview:{items:[],message:'Your Swiggy cart is empty.'}})
      }
      if (applying) {
        const current = summarize(raw,choice,saved.addressLine,quantity)
        if (!current || !sameOrder(review.summary,current) ||
            JSON.stringify(current.groups)!==JSON.stringify(review.summary.groups)) return fail('Cart changed. Refresh the bill.')
        const extras = resolveExtras(current.groups,req.body.extras)
        if (!extras) return fail('Check the number of extras selected.')
        choice.addons = extras.selected
      }
      let cartItems
      let existingMatch=false
      let preserved=[]
      if (action === 'add' || action==='replace' || applying) {
        const cart = raw.data
        const empty = cartState(cart)==='empty'
        const currentRestaurantId=String(cart.restaurant?.id ?? '')
        const sameRestaurant=currentRestaurantId===restaurantId
        if(!empty && !currentRestaurantId && action==='add')
          return fail('Swiggy did not identify the restaurant. Review your current cart before adding another dish.')
        if (!empty && !sameRestaurant && action!=='replace') {
          if(action!=='add') return fail('Your restaurant changed. Refresh your bill.')
          return offerReplacement(initialCart,'Swiggy reports a different or unverified restaurant. Nothing was changed.')
        }
        const existing=empty || action==='replace' ? [] : cart.items
        const current=existing.find(row=>String(row.menu_item_id)===id)
        if(action==='add' && current){
          if(!summarize(raw,choice,saved.addressLine,quantity))
            return fail('Your cart already contains items with this dish. Match the quantity and choices, then select Review cart. Nothing was changed.')
          existingMatch=true
        }
        preserved=existing.filter(row=>String(row.menu_item_id)!==id).map(replacementLine).sort()
        cartItems=existing.map(cartItemInput)
        if(!existingMatch && cartItems.some(row=>!row.id || row.id==='undefined' || row.id==='null' ||
          !Number.isInteger(row.quantity) || row.quantity<1 || (row.variants && row.variantsV2) ||
          [row.variants,row.variantsV2,row.addons].some(group=>group?.some(option=>
            !option.group || !option.id || [option.group,option.id].some(value=>['null','undefined'].includes(value))))))
          return fail('Swiggy did not supply all existing item options. Your cart was left unchanged.')
        if(action==='add' && !current) {
          const row={id,quantity}
          if(choice.variants?.length) row[choice.options.format]=choice.variants
          if(choice.addons) row.addons=choice.addons
          cartItems.push(row)
        }
        if(applying) {
          const row={id,quantity}
          if(choice.variants?.length) row[choice.options.format]=choice.variants
          if(choice.addons) row.addons=choice.addons
          cartItems=cartItems.map(item=>item.id===id ? row : item)
        }
      }
      if (!existingMatch && (action === 'add' || action==='replace' || applying)) {
        stage = 'cart update'
        mutation = true
        const row = { id, quantity }
        if (choice.variants?.length) row[choice.options.format] = choice.variants
        if (choice.addons) row.addons = choice.addons
        rememberCart()
        await call('update_food_cart', { restaurantId, addressId, cartItems: action==='add' || applying ? cartItems : [row] })
        raw = await read()
        if(!raw) return
        const remaining=(raw.data.items ?? []).filter(row=>String(row.menu_item_id)!==id).map(replacementLine).sort()
        if(JSON.stringify(remaining)!==JSON.stringify(preserved))
          return preview(raw,'Other items changed during the update. Check every item before refreshing the bill.')
      }
      const summary = summarize(raw, choice, saved.addressLine, quantity)
      if (!summary) return preview(raw,'Swiggy has not confirmed the selected dish, options and price. Refresh the bill before ordering.')
      if (summary.ready && !summary.upi.length && (!summary.methods.length || summary.methods.some(m => /upi/i.test(m)))) {
        const options = await call('get_payment_options',{addressId:summary.addressId}).catch(() => ({}))
        const view = options.data ?? options
        if (!view.addressId || matchesAddress(addressId,view.addressId)) summary.upi = methodsFor(view)
      }
      if (placing) {
        if (!summary.ready || !sameOrder(review.summary,summary)) return fail('Your cart or total changed. Refresh the bill and confirm the updated amount before ordering.')
        if (method==='cash' ? !summary.cash : !summary.upi.some(option=>option.key===method))
          return fail('That payment option is no longer available. Refresh the bill and choose an available method.')
        mutation = true
        const args = upi ? {paymentMethod:'UPI', ...(upi.kind === 'qr' ? {generateUPIQR:true} : {intentApp:upi.id})}
          : {paymentMethod:summary.cash}
        stage='order placement'
        const result = await call('place_food_order', { addressId, ...args })
        const order = result.data ?? result
        placement=order
        if (upi && (order.status === 'PENDING_PAYMENT' || order.normalizedStatus === 'pending')) {
          stage='payment setup'
          req.session.payment = startPayment(order, summary, upi, summary.addressId,addressId)
          if(req.session.cartContext) req.session.cartContext.paymentOrderId=order.orderId
          return res.json({payment:publicPayment(req.session.payment)})
        }
        if (!order.orderId || order.status === 'PENDING_PAYMENT' ||
            !(order.normalizedStatus === 'success' || order.status === 'CONFIRMED')) {
          throw Object.assign(new Error('Unconfirmed placement'),{code:'ORDER_UNCONFIRMED'})
        }
        req.session.lastOrder=String(order.orderId)
        delete req.session.cartContext
        return res.json({ orderId: req.session.lastOrder })
      }
      if (choice.options) req.session.lastCustomization = {
        selection:choice.selection, variants:choice.variants, addons:choice.addons, divisor:choice.divisor,
      }
      rememberCart()
      const ticket = { choice, summary, token: randomUUID(), expires: Date.now() + 120000 }
      reviews.set(key, ticket)
      setTimeout(() => { if (reviews.get(key) === ticket) reviews.delete(key) }, 120000).unref()
      res.json({ summary, token: ticket.token, expires:ticket.expires, paymentBlocked:unresolved, existingMatch,
        ...(existingMatch ? {message:'Your cart already contains items matching this selection. No changes made.'} : {}) })
    }, { timeout: placing ? 20000 : 7000 })
  } catch (error) {
    if (res.headersSent) return
    if (placing && mutation) {
      console.warn('Checkout confirmation failed',stage,error.name,error.code)
      if(upi){
        const payment={state:'uncertain',kind:upi.kind,total:review.summary.total,
          context:{orderId:placement?.orderId},next:0,until:0}
        req.session.payment=payment
        return res.json({payment:publicPayment(payment)})
      }
      return fail('Order status unknown. Check Swiggy Orders before trying again.')
    }
    if (error.code?.startsWith?.('CART_ADDRESS_')) {
      console.warn('Checkout address verification',error.code,mutation?'after update':'before update')
      const reason=error.code==='CART_ADDRESS_MISSING' ? 'Swiggy omitted the cart address.' :
        error.code==='CART_ADDRESS_AMBIGUOUS' ? 'Swiggy returned a shortened address that could not be uniquely matched.' :
        'The cart address differs from the one selected for this meal.'
      return res.status(409).json({
        message:reason+(mutation?' The cart may have changed. Review it before adding again.':' Nothing was changed.'),
        cartAddress:error.cartAddress,
        code:error.code,
      })
    }
    if (mutation) return fail('Update uncertain. Check your Swiggy cart and orders before trying again.')
    if (error.code === 401 || error.name === 'UnauthorizedError') return next(error)
    console.warn('Checkout request failed', stage, error.name, error.code)
    if (error.code === 429) return fail('Swiggy is limiting requests. Wait a moment, then retry.')
    if (error.code === 'TOOL_FAILED') return fail('Swiggy could not read the cart. Check your Swiggy connection and retry.')
    if (error.code === 'INVALID_RESULT') return fail('Swiggy returned an unreadable cart response. Retry in a moment or review your cart in Swiggy.')
    fail('Could not connect to Swiggy to read the cart. Check your connection and retry.')
  } finally { busy.delete(key) }
}
