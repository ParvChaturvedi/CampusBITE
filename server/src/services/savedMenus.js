// Only normalized menu fields in the encrypted login session. Offline rows cannot authorize checkout.
const lifetime = 3600000
const words = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/)

export function savePage(session,args,page,now=Date.now()) {
  if (!page.items.length || page.stale || page.asOf) return
  const {addressId,query,offset}=args
  const previous = (session.menuHistory ?? []).filter(p => now-p.at < lifetime &&
    !(p.addressId===addressId && p.query===query && p.offset===offset))
  const items = page.items.slice(0,30).map(({id,restaurantId,restaurant,name,priceInr,imageUrl,rating,veg,available,bestseller,customizable}) =>
    ({id,restaurantId,restaurant,name,priceInr,imageUrl,rating,veg,available,bestseller,customizable,savedOnly:true}))
  session.menuHistory = [{addressId,query,offset,items,at:now},...previous].slice(0,10)
}

export function savedPage(session,args,now=Date.now(),anyDish=false) {
  const pages = (session.menuHistory ?? []).filter(p=>p.addressId===args.addressId && now-p.at<lifetime)
  const exact = pages.find(p=>p.query.toLowerCase()===args.query.toLowerCase() && p.offset===args.offset)
  if (exact) return {items:exact.items,asOf:exact.at,stale:true,nextOffset:null}
  if (args.offset) return null
  const terms=words(args.query)
  const found=new Map()
  let asOf=now
  for (const page of pages) {
    for (const item of page.items) {
      const name = words(item.name).join(' ')
      if (!anyDish && !terms.every(term=>term && name.includes(term))) continue
      const key=JSON.stringify([item.restaurantId ?? item.restaurant,item.id ?? item.name])
      if (!found.has(key)) found.set(key,item)
      asOf=Math.min(asOf,page.at)
    }
  }
  return found.size ? {items:[...found.values()],asOf,stale:true,nextOffset:null} : null
}

export async function readWithHistory(session,name,args,read) {
  try {
    const page=await read()
    if (name==='search_menu') savePage(session,args,page)
    if (name==='get_addresses' && !page.stale) {
      session.savedAddresses={at:Date.now(),hasMore:page.hasMore,addresses:page.addresses.filter(a=>a?.id!=null)
        .map(a=>({id:a.id,addressTag:a.addressTag||a.addressCategory||a.addressLine}))}
    }
    return page
  } catch(error) {
    if (error.code!==429) throw error
    const saved=session.savedAddresses
    if (name==='get_addresses' && saved && Date.now()-saved.at<lifetime && saved.addresses.length)
      return {...saved,stale:true}
    const page=name==='search_menu' && savedPage(session,args)
    if (page) return {...page,retryAfter:error.retryAfter}
    throw error
  }
}
