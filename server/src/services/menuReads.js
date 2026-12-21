// Session-scoped read cache. Cart, order and payment operations always use live tools.
const sessions = new Map()
function account(id) {
  if (!sessions.has(id)) {
    const state = {entries:new Map(), pending:new Map(), until:0}
    sessions.set(id,state)
    state.timer=setTimeout(()=>sessions.delete(id),3600000).unref()
  }
  return sessions.get(id)
}

export function limited(id, header, now=Date.now()) {
  const seconds = Number(header)
  const delay = seconds > 0 ? seconds*1000 : Date.parse(header)-now
  const state=account(id)
  state.until=Math.max(state.until, now+(delay>0 ? delay : 60000))
  return Math.ceil((state.until-now)/1000)
}

export function retryAfter(id) {
  return Math.max(0,Math.ceil(((sessions.get(id)?.until ?? 0)-Date.now())/1000))
}

export async function menuRead(id,name,args,live,force=false) {
  const state=account(id)
  const address=name==='get_addresses'
  const key=address ? 'addresses' : JSON.stringify([args.addressId,args.query.trim().toLowerCase(),args.offset])
  const hit=state.entries.get(key)
  const age=hit ? Date.now()-hit.time : Infinity
  if (age < (address ? 300000 : force ? 10000 : 120000)) return {...structuredClone(hit.value),asOf:hit.time}
  if (state.pending.has(key)) return structuredClone(await state.pending.get(key))
  const read=async()=>{
    try {
      if (retryAfter(id)) throw Object.assign(new Error('Cooldown'),{code:429})
      const value=await live()
      if (state.entries.size>=30) state.entries.delete(state.entries.keys().next().value)
      state.entries.set(key,{time:Date.now(),value})
      return value
    } catch(error) {
      if (Number(error.code ?? error.cause?.code)!==429 && !retryAfter(id)) throw error
      const seconds=retryAfter(id) || limited(id)
      if (age<600000) {
        const value=structuredClone(hit.value)
        for (const item of value.items ?? []) item.savedOnly=true
        return {...value,asOf:hit.time,stale:true,retryAfter:seconds}
      }
      throw Object.assign(new Error('Swiggy rate limit'),{code:429,retryAfter:seconds})
    }
  }
  state.pending.set(key,read())
  try { return structuredClone(await state.pending.get(key)) }
  finally { state.pending.delete(key) }
}
