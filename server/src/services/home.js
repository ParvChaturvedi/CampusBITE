import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js'
import { homeQueries, allowed, personalize } from '../../../client/src/utils/profile.js'
import { estimate } from '../../../client/src/utils/nutrition.js'
import { restaurantNutrition } from '../../../client/src/utils/restaurantNutrition.js'

export function homeFailure(error, stage) {
  const code = error.cause?.code ?? error.code
  if (stage === 'profile') return {status:503,message:'Could not load your saved fitness profile. Please retry.'}
  if (Number(code) === 429) return {status:429,message:'Swiggy is limiting requests.'}
  const task = {connect:'connect to Swiggy',addresses:'load saved addresses',menus:'load nearby menus'}[stage]
  const retry = [-32001,408,502,503,504,'ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET'].includes(code) ||
    ['TimeoutError','AbortError'].includes(error.name) || error.message === 'fetch failed'
  return {status:502,message:'Could not ' + task + '. Please retry.',retry}
}

export async function loadHome(connect, preferred, profile, lookup) {
  const started = Date.now()
  let delivery
  for (let attempt = 0; attempt < 2; attempt++) {
    let stage = 'connect'
    try {
      const result = await connect(async call => {
        if (!delivery) {
          stage = 'addresses'
          delivery = deliveryOptions(await call('get_addresses', {}),preferred)
        }
        const {addressId} = delivery
        if (!addressId) return {...delivery, meals:[], snacks:[]}
        stage = 'menus'
        const picks = await recommendations(profile,
          query => call('search_menu',{query,addressId,offset:0}), lookup)
        return {...delivery,...picks,refreshedAt:picks.asOf ?? Date.now()}
      })
      return result
    } catch (error) {
      if (error instanceof UnauthorizedError || error.code === 401 || error.name === 'InvalidGrantError') throw error
      const failure = homeFailure(error,stage)
      console.warn('Home request failed',stage,error.name,error.cause?.code ?? error.code)
      if (!failure.retry || attempt || Date.now()-started > 14500) {
        if (delivery?.addressId) return {...delivery, meals:[], snacks:[], menuError:failure.message,limited:failure.status === 429}
        throw Object.assign(error,{homeFailure:failure})
      }
      await new Promise(resolve=>setTimeout(resolve,350))
    }
  }
}

export function deliveryOptions({ addresses, hasMore }, preferred) {
  const options = addresses.filter(a => a?.id != null && String(a.id).trim()).map(a => ({
    id: String(a.id), label: a.addressTag || a.addressCategory || a.addressLine || 'Saved address',
  }))
  const single = !hasMore && addresses.length === 1 && !preferred
  const selected = single ? options[0] : options.find(a => a.id === preferred)
  return { addresses: options, addressId: selected?.id ?? null }
}

function distinct(meals, seen) {
  return meals.filter(meal => {
    const key = JSON.stringify([meal.restaurantId ?? meal.restaurant, meal.id ?? meal.name.toLowerCase()])
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export async function recommendations(profile, search, lookup) {
  const { meals, snack } = homeQueries(profile)
  const terms = snack ? [...meals, snack] : meals
  const pages = []
  const started = Date.now()
  let limited = false
  for (const term of terms) {
    if (Date.now()-started > 11000) break
    try {
      const value = await search(term)
      pages.push({status:'fulfilled',value})
      if (value.stale) { limited = true; break }
    }
    catch (reason) {
      if (reason instanceof UnauthorizedError || reason.code === 401 || reason.name === 'InvalidGrantError') throw reason
      pages.push({status:'rejected',reason})
      if (homeFailure(reason,'menus').status === 429) {
        limited = true
        if (!pages.some(p=>p.status === 'fulfilled')) throw reason
        break
      }
    }
  }
  const failures = pages.filter(page => page.status === 'rejected')
  if (failures.length && failures.length === pages.length) throw failures[0].reason

  const candidates = pages.flatMap((page, i) => page.status === 'fulfilled'
    ? page.value.items.filter(item => allowed(item, profile)).map(item => ({
      ...item, snack: i === meals.length, nutrition: restaurantNutrition(item) ?? estimate(item),
    }))
    : [])
  const missing = candidates.filter(item => !item.nutrition).map(item => item.name)
  let cache = new Map()
  let cacheUnavailable = false
  if (lookup && missing.length) {
    try { cache = await lookup(missing) }
    catch { cacheUnavailable = true }
  }
  const enriched = candidates.map(item => {
    const hit = !item.nutrition && cache.get(item.name)
    if (!hit) return item
    return { ...item, ingredients: hit.ingredients, range: hit.range, nutrition: estimate(item, hit.reference) }
  })
  // Recheck exclusions after attaching any cached ingredient suggestions.
  const ranked = personalize(enriched, profile)
  const seen = new Set()
  const picks = distinct(ranked.filter(m => !m.snack), seen).slice(0, 6)
  const snacks = distinct(ranked.filter(m => m.snack), seen).slice(0, 5)
  const timestamps = pages.map(p=>p.value?.asOf).filter(Number.isFinite)
  return { meals: picks, snacks, partial: failures.length > 0 || pages.length < terms.length, cacheUnavailable, limited,
    ...(timestamps.length ? {cached:true,asOf:Math.min(...timestamps)} : {}) }
}

// Keep only the most recent Home response per signed-in session, before checkout tokens are attached.
const feeds = new Map()
export async function homeFeed(session, key, address, force, fetchFeed, now = Date.now) {
  let state = feeds.get(session)
  if (!state) {
    state = {until:0}
    feeds.set(session,state)
  }
  clearTimeout(state.timer)
  state.timer = setTimeout(()=>feeds.delete(session), 600000).unref()
  if (state.pending) {
    await state.pending.catch(()=>{})
    return homeFeed(session,key,address,false,fetchFeed,now)
  }
  const sameAddress = state.address === address || state.saved?.addressId === address
  const saved = state.key === key && sameAddress && now()-state.time < 300000 ? state.saved : null
  const blocked = () => ({
    ...(saved ?? {addresses:[],addressId:null,meals:[],snacks:[],menuError:'Swiggy is limiting requests.'}),
    cached:Boolean(saved), retryAfter:Math.ceil((state.until-now())/1000),
  })
  if (state.until > now()) return structuredClone(blocked())
  if (saved && now()-state.time < (force ? 10000 : 60000)) return structuredClone({...saved,cached:true})
  state.pending = (async ()=>{
    let result
    try { result = await fetchFeed() }
    catch (error) {
      if (error.homeFailure?.status !== 429) throw error
      state.until = now()+(error.retryAfter || 60)*1000
      return blocked()
    }
    if (result.limited) {
      state.until = now()+60000
      if (saved && result.addressId === saved.addressId && !result.meals.length && !result.snacks.length) return blocked()
    }
    if (result.refreshedAt && !result.menuError) {
      Object.assign(state,{saved:result,key,address,time:now()})
    }
    return result.limited ? {...result,retryAfter:60} : result
  })()
  try { return structuredClone(await state.pending) }
  finally { state.pending = null }
}
