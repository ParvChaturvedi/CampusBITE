import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Trophy } from 'lucide-react'
import { api } from '../api'

export default function League(){
  const [data,setData]=useState(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [version,reload]=useState(0)
  useEffect(()=>{
    let active=true
    api.community('league').then(result=>{if(active){setData(result);setError('')}})
      .catch(err=>{if(active)setError(err.message)})
    return ()=>{active=false}
  },[version])
  async function update(event){
    event.preventDefault()
    const body=Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    try {
      await api.community('league',{action:me?'leave':'join',...body})
      setData(null)
      reload(v=>v+1)
    }catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  const me=data?.board.find(row=>row.me)
  const points=data?.challenges.reduce((n,c)=>n+(c.progress===c.goal?c.points:0),0)
  return <section className="w-full min-w-0 self-start text-left">
    <div className="rounded-3xl bg-[#103e35] p-5 text-white">
      <div className="flex items-center justify-between"><h1 className="text-3xl font-black tracking-tight">Fit League</h1><Trophy className="text-amber-300" size={32}/></div>
      {data && <><p className="mt-5 text-2xl font-bold">{points} / 60 pts</p>
        <p className="mt-1 text-xs text-emerald-100">Week of {data.start} · Resets Monday at midnight IST</p></>}
    </div>
    {error && <p role="alert" className="mt-4 text-red-800">{error} <button className="underline" onClick={()=>reload(v=>v+1)}>Retry</button></p>}
    {!data && !error && <p className="mt-4">Loading weekly challenges…</p>}
    {data && <>
      <div className="mt-6 flex items-center justify-between"><h2 className="text-xl font-bold">This week</h2><Link className="text-sm font-bold text-orange-800" to="/diary">Log a meal →</Link></div>
      <p className="mt-2 text-sm text-stone-600">Earn points once per challenge from this week’s diary. Editing your diary updates your score. Calories and weight never count.</p>
      {data.challenges.map(c=><article key={c.title} className="mt-3 rounded-2xl border border-stone-200 p-4">
        <div className="flex items-start justify-between gap-2 text-sm font-bold"><h3>{c.title}</h3><span className="shrink-0 rounded-full bg-orange-50 px-2 py-1 text-xs text-orange-900">+{c.points} pts</span></div>
        <div className="mt-3 flex items-center gap-3"><progress aria-label={c.title} max={c.goal} value={c.progress} className="h-2 min-w-0 flex-1 accent-emerald-700"/><span className="text-xs font-bold text-emerald-800">{c.goal===c.progress?'Complete':c.progress+' / '+c.goal}</span></div>
      </article>)}
      <div className="mt-7 flex items-center justify-between"><h2 className="text-xl font-bold">Campus leaderboard</h2>
        <button disabled={busy} className="text-sm font-bold text-orange-800" onClick={()=>reload(v=>v+1)}>Refresh</button></div>
      {!me ? <form onSubmit={update} className="mt-3 grid gap-3 rounded-2xl bg-orange-50 p-4 text-sm">
        <strong>Your progress is private</strong>
        <p>Agree on a campus code with friends. Anyone joining that code can see your nickname and points. Leave anytime to remove your listing.</p>
        <label>Campus code<input required name="campus" pattern="[A-Za-z0-9\-]{4,24}" placeholder="4–24 letters, numbers or hyphens" className="mt-1 w-full rounded-xl bg-white p-3 uppercase placeholder:normal-case"/></label>
        <label>Public nickname<input required maxLength={24} name="nickname" className="mt-1 w-full rounded-xl bg-white p-3"/></label>
        <button disabled={busy} className="rounded-xl bg-swiggy p-3 font-bold">Join League</button>
      </form> : <>
        <p className="my-3 break-words text-sm text-stone-600">{data.campus} · {data.board.length} {data.board.length===1?'participant':'participants'}</p>
        <ol>{data.board.map((row,i)=><li key={i} className={'flex items-center gap-3 rounded-xl p-3 text-sm '+(row.me?'bg-emerald-50 text-emerald-950':'')}>
          <span>#{data.board.findIndex(r=>r.points===row.points)+1}</span>
          <strong className="min-w-0 flex-1 break-words">{row.nickname}{row.me?' (you)':''}</strong><span>{row.points} pts</span>
        </li>)}</ol>
        <form onSubmit={update}><button disabled={busy} className="mt-4 text-sm font-semibold text-red-800 underline">Leave League</button></form>
      </>}
    </>}
  </section>
}
