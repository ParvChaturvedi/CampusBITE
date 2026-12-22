import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bike, ReceiptText, RefreshCw } from 'lucide-react'
import { api } from '../api'

const button='rounded-xl bg-orange-50 px-3 py-2 text-sm font-bold text-orange-900 disabled:opacity-50'
const label=s=>s?.replaceAll('_',' ').toLowerCase()

function Failure({error,retry}){
  return <div role="alert" className="my-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-950">
    <p>{error.message}</p>
    {error.status===401 ? <form method="post" action="/api/swiggy/connect"><button className="mt-2 underline">Reconnect Swiggy</button></form> :
      <button className="mt-2 font-bold underline" onClick={retry}>Retry</button>}
  </div>
}

function Tracker({id,finish}){
  const [update,setUpdate]=useState(null)
  const [error,setError]=useState(null)
  const [version,refresh]=useState(0)
  useEffect(()=>{
    let stopped=false,timer
    async function poll(){
      if(document.hidden){timer=setTimeout(poll,5000);return}
      try{
        const data=await api.orders('/track',{orderId:id})
        if(stopped)return
        setUpdate({...data,time:new Date().toLocaleTimeString()})
        if(data.terminal)finish(id,data)
        else if(data.seconds)timer=setTimeout(poll,data.seconds*1000)
      }catch(err){if(!stopped)setError(err)}
    }
    timer=setTimeout(poll,0)
    return ()=>{stopped=true;clearTimeout(timer)}
  },[id,version,finish])
  function retry(){setError(null);refresh(v=>v+1)}
  return <div className="my-3 rounded-2xl bg-[#103e35] p-4 text-white">
    <div className="flex items-center gap-2 text-sm font-bold text-emerald-100"><Bike size={20}/> Delivery update</div>
    {!update && !error && <p role="status" className="mt-2">Checking Swiggy…</p>}
    {update && <>
      <p className="mt-3 text-lg font-bold">{update.status}</p>
      {update.subtitle && <p className="text-sm">{update.subtitle}</p>}
      {!update.terminal && <p className="mt-1 text-sm">{update.eta || (update.deliveryBy ? 'Expected by '+new Date(update.deliveryBy).toLocaleTimeString() : 'ETA unavailable')}</p>}
      <p className="mt-3 text-xs text-emerald-100">Checked {update.time}{update.seconds && !error ? ' · Auto-refresh on' : ''}</p>
      {!update.terminal && !update.seconds && !error && <button className="mt-3 text-sm underline" onClick={retry}>Check status</button>}
    </>}
    {error && <Failure error={error} retry={retry}/>}
  </div>
}

function Details({order}){
  const [data,setData]=useState(null)
  const [error,setError]=useState(null)
  const [version,retry]=useState(0)
  useEffect(()=>{
    let active=true
    const timer=setTimeout(()=>api.orders('/details',{orderId:order.id})
      .then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(e)}),0)
    return ()=>{active=false;clearTimeout(timer)}
  },[order.id,version])
  if(error)return <Failure error={error} retry={()=>{setError(null);retry(v=>v+1)}}/>
  if(!data)return <p className="mt-3 text-sm">Loading dishes…</p>
  return <div className="mt-3 border-t border-stone-200">
    {order.delivered && <p className="my-3 text-sm text-stone-600">Choose what you ate and confirm your portion and date in the diary. Extras can change nutrition.</p>}
    {!data.items.length && <p>Item details unavailable.</p>}
    {data.items.map((meal,i)=><div key={i} className="border-b border-stone-100 py-3 text-sm">
      <strong>{meal.quantity && meal.quantity+' × '}{meal.name}</strong>
      {order.delivered && <Link to="/diary" state={{meal}} className="mt-2 block font-bold text-emerald-800">Log my portion →</Link>}
    </div>)}
  </div>
}

export default function Orders(){
  const {state}=useLocation()
  const [selected,select]=useState(state?.track)
  const [details,expand]=useState(null)
  const [data,setData]=useState(null)
  const [addressId,choose]=useState('')
  const [error,setError]=useState(null)
  const [busy,setBusy]=useState(true)
  const [version,reload]=useState(0)
  const [finished,finish]=useState({})
  const terminal=useState(()=> (id,update)=>finish(old=>({...old,[id]:update})))[0]
  useEffect(()=>{
    let active=true
    const timer=setTimeout(async()=>{
      try{
        const result=await api.orders('',{addressId})
        if(active)setData(result)
      }catch(err){if(active)setError(err)}
      finally{if(active)setBusy(false)}
    },0)
    return ()=>{active=false;clearTimeout(timer)}
  },[addressId,version])
  function refresh(){setBusy(true);setError(null);reload(v=>v+1)}
  const rows=(data?.orders ?? []).map(o=>finished[o.id]?{...o,active:false,status:finished[o.id].status,delivered:finished[o.id].delivered}:o)
  const groups=[rows.filter(o=>o.active),rows.filter(o=>!o.active)]
  return <section className="w-full min-w-0 self-start text-left">
    <div className="flex items-center justify-between">
      <h1 className="text-3xl font-black tracking-tight">Orders</h1>
      <button disabled={busy} onClick={refresh} className={button}><RefreshCw size={15} className="mr-1 inline"/> Refresh</button>
    </div>
    <p className="mt-2 text-sm text-stone-600">Track deliveries and log your share of past meals.</p>
    <Link className="mt-4 block rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-900" to="/diary">View my meal diary →</Link>
    {busy && <p role="status" className="my-4">Checking your orders…</p>}
    {error && <Failure error={error} retry={refresh}/>}
    {data?.addresses && <div className="mt-4 text-sm">
      {data.addresses.length ? <><p>Choose a saved address for Swiggy’s location check. History includes all addresses.</p>
        <select aria-label="Saved address" className="mt-2 w-full rounded-xl border p-3" disabled={busy} value={addressId} onChange={e=>{choose(e.target.value);refresh()}}>
          <option value="" disabled>Choose an address</option>
          {data.addresses.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}
        </select></> : 'Save an address in Swiggy to load your order history.'}
    </div>}
    {!busy && state?.track && !rows.some(o=>o.id===state.track) && <Tracker id={state.track} finish={terminal}/>}
    {data?.orders && !rows.length && <div className="my-6 rounded-2xl bg-stone-50 p-6 text-center"><ReceiptText className="mx-auto mb-3"/>No recent orders found.<Link className="mt-3 block font-bold text-orange-800" to="/discover">Discover meals</Link></div>}
    {groups.map((group,i)=>group.length>0 && <section key={i}>
      <h2 className="mt-6 mb-3 text-xl font-extrabold">{i?'Recent orders':'In progress'}</h2>
      {group.map(o=><article key={o.id} className="mb-4 rounded-2xl border border-stone-200 p-4 break-words">
        <div className="flex items-start justify-between gap-2"><h3 className="font-bold">{o.restaurant || 'Food order'}</h3><strong className="shrink-0 text-sm">{o.total}</strong></div>
        <p className="mt-1 text-xs text-stone-600">{o.time} · #{o.id}</p>
        <p className="my-2 text-sm">{o.items}</p>
        <p className={'mb-3 text-xs font-bold capitalize '+(o.delivered?'text-green-800':'text-stone-700')}>{label(o.status)}</p>
        {o.active && selected===o.id && <Tracker id={o.id} finish={terminal}/>}
        <div className="flex flex-wrap gap-2">
          {o.active && <button className={button} onClick={()=>select(selected===o.id?null:o.id)}>{selected===o.id?'Stop tracking':'Track live'}</button>}
          <button className={button} aria-expanded={details===o.id} onClick={()=>expand(details===o.id?null:o.id)}>{details===o.id?'Hide dishes':o.delivered?'View dishes & log':'View dishes'}</button>
        </div>
        {details===o.id && <Details order={o}/>}
      </article>)}
    </section>)}
    {rows.length>0 && <p className="text-xs text-stone-500">Up to 15 recent orders from Swiggy, across all addresses.</p>}
  </section>
}
