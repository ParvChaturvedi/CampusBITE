import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { UsersRound } from 'lucide-react'
import { create } from 'zustand'
import { api } from '../api'

const usePlans = create((set,get)=>({
  plans:[],busy:false,error:'',version:0,
  async refresh(){
    const {version,busy}=get()
    if(busy) return
    try {
      const plans=await api.community('together')
      if(get().version===version) set({plans})
    } catch(err){if(get().version===version) set({error:err.message})}
  },
  async act(body){
    if(get().busy) return
    set(s=>({busy:true,error:'',version:s.version+1}))
    try {
      const plan=await api.community('together',body)
      set(s=>({plans:[plan,...s.plans.filter(p=>p.id!==plan.id)]}))
      return true
    } catch(err){set({error:err.message})}
    finally {set({busy:false})}
  },
}))
const primary='w-full rounded-xl bg-swiggy p-3 font-bold disabled:opacity-50'
const field='mt-1 w-full rounded-xl border border-stone-300 bg-white p-3 font-normal'
const time=p=>new Date(p.expires).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})

export function TogetherPrompt(){
  const {plans,act,refresh,busy,error}=usePlans()
  const dialog=useRef(null)
  const [later,defer]=useState('')
  const {pathname}=useLocation()
  const active=plans.some(p=>['open','pending','confirmed'].includes(p.status))
  const invite=plans.find(p=>p.host && p.status==='pending' && p.id!==later)
  const show=invite && !['/payment','/cart','/onboarding'].includes(pathname)
  useEffect(()=>{
    let stopped=false,timer
    async function poll(){
      if(!document.hidden) await refresh()
      if(!stopped) timer=setTimeout(poll,active ? 3000 : 30000)
    }
    timer=setTimeout(poll,0)
    return ()=>{stopped=true;clearTimeout(timer)}
  },[active,refresh,pathname])
  useEffect(()=>{
    if(show && !dialog.current.open) dialog.current.showModal()
  },[show])
  if(!show) return null
  return <dialog ref={dialog} aria-labelledby="invite" onCancel={()=>defer(invite.id)} className="m-auto w-[90%] max-w-sm rounded-3xl p-6 text-left backdrop:bg-black/50">
    <h2 id="invite" className="text-xl font-black">Someone joined your plan</h2>
    <p className="my-3 break-words">{invite.restaurant} · {invite.spot}</p>
    <p className="mb-5 text-sm">Agree to meet by {time(invite)}? Each person orders and pays separately. Delivery stays unchanged.</p>
    {error && <p role="alert">{error}</p>}
    <div className="flex gap-3"><button disabled={busy} onClick={()=>act({action:'decline',id:invite.id})} className="w-full rounded-xl border p-3">Decline</button>
    <button disabled={busy} onClick={()=>act({action:'accept',id:invite.id})} className={primary}>Accept</button></div>
    <button className="mt-4 text-sm underline" onClick={()=>defer(invite.id)}>Decide later</button>
  </dialog>
}

export default function Together(){
  const {state}=useLocation()
  const {plans,act,error,busy,refresh}=usePlans()
  const [join,toggle]=useState(false)
  const [copied,copy]=useState('')
  const hosting=plans.some(p=>p.host && ['open','pending'].includes(p.status))
  async function submit(event){
    event.preventDefault()
    const form=event.currentTarget
    const ok=await act({action:join?'join':'create',...Object.fromEntries(new FormData(form))})
    if(ok) form.reset()
  }
  return <section className="w-full min-w-0 self-start text-left">
    <div className="rounded-3xl bg-[#103e35] p-5 text-white">
      <UsersRound className="mb-4 text-orange-200"/>
      <h1 className="text-3xl font-black tracking-tight">Fit Together</h1>
      <p className="mt-2 text-sm text-emerald-100">Meet friends at a campus pickup point. Keep your meals, bills and order history private.</p>
    </div>
    <p className="my-4 text-sm">Plans last 30 minutes. Order separately and arrange your own pickup. This won’t combine deliveries or change fees.</p>
    <div className="mb-4 flex gap-1 rounded-xl bg-stone-100 p-1">
      {['Create plan','Join by code'].map((label,i)=><button key={label} aria-pressed={join===Boolean(i)} onClick={()=>toggle(Boolean(i))} className="flex-1 rounded-lg p-2 text-sm font-bold aria-pressed:bg-white aria-pressed:text-orange-800">{label}</button>)}
    </div>
    {hosting && !join ? <p className="text-sm">Share the code below or close your plan to start another.</p> :
    <form key={String(join)} onSubmit={submit} className="grid gap-3 text-sm font-semibold">
      {join ? <label>Invitation code<input className={field} required name="code" maxLength={12} placeholder="12 characters" /></label> : <>
        <label>Restaurant<input required className={field} maxLength={100} name="restaurant" defaultValue={state?.restaurant} placeholder="Restaurant and branch"/></label>
        <label>Public meeting spot<input required className={field} maxLength={60} name="spot" placeholder="Campus main gate"/></label>
      </>}
      <p className="text-xs font-normal text-stone-600">{join?'Joining sends an anonymous request. You can withdraw at any time.':'Only share the code with your friend. They’ll see the restaurant and meeting spot. Leave out personal details.'}</p>
      <button disabled={busy} className={primary}>{join?'Request to join':'Create invitation'}</button>
    </form>}
    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    <div className="mt-6 flex justify-between"><h2 className="text-xl font-bold">Your plans</h2><button onClick={refresh} className="text-sm font-bold text-orange-800">Refresh</button></div>
    {!plans.length && <p className="mt-2 text-sm text-stone-600">No active plans yet.</p>}
    {plans.map(p=><article key={p.id} className="mt-3 break-words rounded-2xl border border-stone-200 p-4 text-sm">
      <p className="font-bold text-emerald-800">{{open:'Waiting for a friend',pending:p.host?'Join request received':'Waiting for the host',confirmed:'Meetup confirmed',closed:'Plan closed'}[p.status]}</p>
      <h3 className="mt-2 text-lg font-bold">{p.restaurant}</h3><p>{p.spot} · By {time(p)}</p>
      {p.code && <div className="my-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-50 p-3">
        <code className="select-all font-bold tracking-wider">{p.code}</code>
        <button className="font-bold text-orange-900" onClick={async()=>{try{await navigator.clipboard.writeText(p.code);copy(p.id)}catch{copy('manual')}}}>{copied===p.id?'Copied':copied==='manual'?'Select code to copy':'Copy code'}</button>
      </div>}
      {p.status==='pending' && p.host && <button disabled={busy} className={primary} onClick={()=>act({action:'accept',id:p.id})}>Accept request</button>}
      {p.status!=='closed' && <button disabled={busy} className="mt-3 underline" onClick={()=>act({action:'cancel',id:p.id})}>{p.status==='pending' && p.host?'Decline':'Cancel plan'}</button>}
    </article>)}
  </section>
}
