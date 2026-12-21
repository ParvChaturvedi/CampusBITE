import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'

const nutrients = {kcal:'Calories (kcal)',protein:'Protein (g)',carbs:'Carbs (g)',fat:'Fat (g)'}
const keys = Object.keys(nutrients)
const localDay = () => {
  const now = new Date()
  return new Date(now - now.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
const field = 'mt-1 w-full rounded-xl border border-stone-300 bg-white p-3'
const rounded = n => Number(n.toFixed(1))

export default function Diary() {
  const location = useLocation()
  const navigate = useNavigate()
  const meal = location.state?.meal
  const [day,setDay] = useState(localDay)
  const [open,setOpen] = useState(Boolean(meal))
  const [grams,setGrams] = useState(meal?.nutrition?.grams ?? '')
  const [entries,setEntries] = useState(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [version,reload] = useState(0)
  const [requestId,newId] = useState(()=>crypto.randomUUID())
  const n = meal?.nutrition
  useEffect(()=>{
    let active=true
    api.diary(day).then(rows=>{if(active)setEntries(rows)}).catch(err=>{if(active)setError(err.message)})
    return ()=>{active=false}
  },[day,version])
  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = {name:form.get('name'),grams:Number(grams),day,requestId,
      source:n ? n.sourceUrl ? 'Menu nutrition' : 'Recipe estimate' : 'Manual'}
    for(const key of keys) body[key]=n ? n[key]*body.grams/(n.grams || 100) : form.get(key) ? Number(form.get(key)) : null
    setBusy(true)
    setError('')
    try {
      await api.logMeal(body)
      setOpen(false)
      setGrams('')
      newId(crypto.randomUUID())
      navigate('/diary',{replace:true,state:null})
      reload(v=>v+1)
    } catch(err) {setError(err.message)}
    finally {setBusy(false)}
  }
  async function remove(id) {
    if(!window.confirm('Remove this meal from your diary?')) return
    setBusy(true)
    try {await api.removeMeal(id); setEntries(rows=>rows.filter(row=>row._id!==id))}
    catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  return <section className="w-full min-w-0 self-start text-left">
    <Link to="/home" className="font-bold text-orange-800">← Home</Link>
    <h1 className="my-4 text-3xl font-black">Meal diary</h1>
    <input aria-label="Diary date" type="date" className={field} max={localDay()} value={day} disabled={busy}
      onChange={e=>{if(e.target.value){setEntries(null);setDay(e.target.value);setError('')}}}/>
    {entries && <div className="my-5 rounded-3xl bg-[#103e35] p-5 text-white">
      <h2 className="font-bold">Daily totals · {entries.length} logged</h2>
      <div className="mt-4 grid grid-cols-2 gap-4">{keys.map(k=>{
        const known=entries.filter(row=>row[k]!=null)
        return <div key={k}><p className="text-xs text-emerald-100">{nutrients[k]}</p>
          <strong className="text-2xl">{known.length || !entries.length ? rounded(known.reduce((s,row)=>s+row[k],0)) : '—'}</strong>
          {known.length<entries.length && <p className="text-xs">{entries.length-known.length} missing</p>}
        </div>
      })}</div>
      <p className="mt-4 text-xs">Totals include estimates and exclude missing values.</p>
    </div>}
    {error && <p role="alert" className="my-3 text-red-800">{error} <button className="underline" onClick={()=>{setError('');reload(v=>v+1)}}>Reload diary</button></p>}
    {!open ? <button className="w-full rounded-xl bg-swiggy p-3 font-bold" onClick={()=>setOpen(true)}>+ Log a meal</button> :
      <form onSubmit={save} className="my-4 rounded-2xl bg-orange-50 p-4">
        <fieldset disabled={busy} className="grid gap-3 text-sm">
          <label>Meal name<input name="name" defaultValue={meal?.name} readOnly={!!n} required maxLength={180} className={field}/></label>
          <label>Amount eaten (g)<input value={grams} onChange={e=>setGrams(e.target.value)} required type="number" min="0.1" max="10000" step="any" className={field}/></label>
          <p>{n ? 'Scaled from the standard recipe. Extras may change these values.' : 'Enter totals for the amount eaten. Leave unknown values blank.'}</p>
          <div className="grid grid-cols-2 gap-3">{keys.map(k=><label key={k}>{nutrients[k]}
            {n ? <strong className="block">{grams ? rounded(n[k]*Number(grams)/(n.grams||100)) : '—'}</strong> :
            <input type="number" name={k} min="0" step="any" className={field}/>}</label>)}</div>
          <button className="rounded-xl bg-swiggy p-3 font-bold">Save meal</button>
          <button type="button" onClick={()=>{setOpen(false);setGrams('');navigate('/diary',{replace:true,state:null})}}>Cancel</button>
        </fieldset>
      </form>}
    {entries?.length===0 && <p className="mt-5 text-stone-600">No meals logged for this day.</p>}
    {entries?.map(row=><article key={row._id} className="border-b border-stone-200 py-4">
      <h3 className="font-bold break-words">{row.name} · {row.grams} g</h3>
      <p className="text-sm">{row.source} · {row.kcal==null?'Unknown calories':rounded(row.kcal)+' kcal'} · {row.protein==null?'Unknown protein':rounded(row.protein)+' g protein'}</p>
      <button disabled={busy} onClick={()=>remove(row._id)} className="mt-2 text-xs font-bold text-red-800">Remove</button>
    </article>)}
  </section>
}
