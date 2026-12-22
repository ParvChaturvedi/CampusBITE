import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { resolveExtras } from '../utils/options'

export default function Cart() {
  const location=useLocation()
  return <CartView key={location.key} state={location.state}/>
}

function CartView({state}) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [approved, approve] = useState(false)
  const [method, select] = useState('')
  const [draft, edit] = useState(null)
  const [expired,setExpired]=useState(()=>Boolean(state?.expires && state.expires<=Date.now()))
  useEffect(()=>{
    if(!state?.expires)return
    const timer=setTimeout(()=>{setExpired(true);approve(false)},Math.max(0,state.expires-Date.now()))
    return ()=>clearTimeout(timer)
  },[state?.expires])
  const bill = state?.summary
  const scan=method.startsWith('qr:')
  const appMethods=(bill?.upi ?? []).filter(m=>m.kind!=='qr')
  function paymentOption(m){
    return <label key={m.key} className="flex items-center gap-3 rounded-xl border border-stone-200 p-3 has-checked:bg-orange-50">
      <input type="radio" name="payment" checked={method===m.key} onChange={()=>{select(m.key);approve(false)}} />{m.label}
    </label>
  }
  const preview=state?.preview
  const [address,setAddress]=useState(preview?.selected || '')
  useEffect(()=>{
    window.scrollTo(0,0)
    if(state?.orderId || state?.summary || state?.preview) return
    let active=true
    const timer=setTimeout(()=>{
      api.checkout({action:'open'}).then(result=>{
        if(active) navigate(result.payment?'/payment':'/cart',{replace:true,state:{...result,quantity:result.summary?.quantity}})
      }).catch(err=>{if(active)setError(err.message)})
    },0)
    return ()=>{active=false;clearTimeout(timer)}
  },[state,navigate])
  async function refresh(destination=address){
    setBusy(true)
    setError('')
    try{
      const result=await api.checkout({action:'open',addressId:destination})
      navigate(result.payment?'/payment':'/cart',{replace:true,state:{...result,quantity:result.summary?.quantity}})
    }catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  if(!bill && !state?.orderId) return <section className="w-full self-start text-left">
    <h1 className="mb-4 text-2xl font-black">Your Swiggy cart</h1>
    {preview && <>
      <h2 className="font-bold">{preview.restaurant}</h2>
      {preview.items.map((item,i)=><div key={i} className="border-b border-stone-200 py-3">
        {item.quantity} × {item.name}<p className="text-sm text-stone-600">{item.choices.join(' · ')}</p>
      </div>)}
      <p role="status" className="my-4 rounded-xl bg-orange-50 p-4 text-sm">{preview.message}</p>
      {preview.alternate && <div className="mb-5 rounded-xl border border-orange-200 p-4">
        <h2 className="font-bold">Address on your Swiggy cart</h2>
        <p className="my-2 text-sm">{preview.addresses.find(a=>a.id===preview.alternate)?.label}</p>
        <button disabled={busy} onClick={()=>refresh(preview.alternate)} className="w-full rounded-xl bg-swiggy p-3 font-bold disabled:opacity-50">
          {busy?'Checking Swiggy…':'Review bill for this address'}
        </button>
      </div>}
      {preview.addresses?.length>0 && <label className="block font-bold">Deliver to
        <select className="mt-2 w-full rounded-xl border p-3 text-sm font-normal" value={address} disabled={busy} onChange={e=>setAddress(e.target.value)}>
          {preview.addresses.map(a=><option key={a.id} value={a.id}>{a.label}{a.id===preview.alternate?' (cart address)':''}</option>)}
        </select>
        <span className="mt-2 block text-sm font-normal">{preview.addresses.find(a=>a.id===address)?.label}</span>
      </label>}
    </>}
    {error && <p className="my-3 text-red-800" role="alert">{error}</p>}
    {!preview && !error ? <p>Loading your cart…</p> :
      <button disabled={busy} onClick={()=>refresh()} className="my-4 w-full rounded-xl bg-swiggy p-4 font-bold">{busy?'Checking Swiggy…':'Refresh bill'}</button>}
    <Link to="/discover" className="block font-bold text-orange-800">Back to Discover</Link>
  </section>
  if (!bill) return <div>{state?.orderId && <><h1 className="mb-4 text-xl font-bold">Order confirmed · {state.orderId}</h1>
    <Link to="/orders" state={{track:String(state.orderId)}} className="mb-4 block rounded-xl bg-swiggy p-3 font-bold">Track order</Link></>}
    <Link to="/home" className="underline">Return to Home</Link></div>
  const original = bill.groups.map(g => bill.addons.filter(c => c.group === g.id).map(c => c.id))
  const picks = draft ?? original
  const extras = resolveExtras(bill.groups,picks)
  const previous = resolveExtras(bill.groups,original)
  const changed = JSON.stringify(original) !== JSON.stringify(picks)
  const estimate = extras?.amount != null && (previous?.amount != null || !bill.addons.length)
    ? Number(bill.subtotal) + bill.quantity * (extras.amount - (previous?.amount ?? 0)) : null
  async function send(action) {
    setBusy(true)
    setError('')
    approve(false)
    try {
      const { selection, quantity, token } = state
      const result = await api.checkout({ action:action==='review'?'open':action, selection, quantity, token, method, variants:state.variants, extras:picks })
      if (result.payment) return navigate('/payment',{replace:true})
      select('')
      edit(null)
      navigate('/cart', { replace: true, state: result.orderId ? result : { selection, quantity:result.summary?.quantity ?? quantity, variants:state.variants, ...result } })
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <section className="w-full self-start text-left">
    <Link className="font-bold text-orange-800" to="/home">← Home</Link>
    <h1 className="mt-5 text-2xl font-black">Review your order</h1>
    {state.existingMatch && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-950">Already in your cart. We kept the existing quantity and choices.</p>}
    <p className="my-4 rounded-2xl bg-orange-50 p-4 text-sm"><strong>Deliver to</strong><br />{bill.address}</p>
    <h2 className="font-bold">{bill.restaurant}</h2>
    <div className="my-3 space-y-2">{(bill.items ?? [{name:bill.name,quantity:bill.quantity,choices:[...bill.variants,...bill.addons].map(c=>c.name)}]).map((item,i)=><div key={i} className="text-sm"><p>{item.quantity} × {item.name}</p>{item.choices?.length>0 && <p className="text-stone-600">{item.choices.join(' · ')}</p>}</div>)}</div>
    {bill.items?.length>1 && <p className="mb-4 text-xs text-stone-600">These items are in one Swiggy cart. Extras below apply only to {bill.name}.</p>}
    {bill.groups.length > 0 && <fieldset disabled={busy || expired || state.paymentBlocked} className="mb-4 space-y-3 rounded-2xl bg-orange-50 p-4">
      <h2 className="font-bold">Customize extras</h2>
      {bill.quantity > 1 && <p className="text-sm">These extras apply to all {bill.quantity} portions.</p>}
      {bill.groups.map((g,i) => <fieldset key={g.id}>
        <legend className="text-sm font-bold">{g.name} · {g.min ? 'Min ' + g.min : 'Optional'}{g.max > 0 && ' · Max ' + g.max}{g.free > 0 && ' · Up to ' + g.free + ' free'}</legend>
        {g.choices.map(c => {
          const checked = picks[i].includes(c.id)
          return <label key={c.id} className="flex items-center gap-2 py-2 text-sm">
            <input type="checkbox" checked={checked} className="accent-orange-600" disabled={!checked && g.max > 0 && picks[i].length >= g.max}
              onChange={() => {
                approve(false)
                edit(picks.map((ids,j) => j !== i ? ids : checked ? ids.filter(id => id !== c.id) : [...ids,c.id]))
              }} />
            <span className="flex-1">{c.name}</span>{c.price != null && <span>+₹{c.price}</span>}
          </label>
        })}
      </fieldset>)}
      {changed && <button disabled={!extras} onClick={() => send('extras')} className="w-full rounded-xl bg-swiggy p-3 font-bold disabled:opacity-50">
        {!extras ? 'Complete required choices' : 'Apply extras' + (estimate == null ? '' : ' · Est. ₹' + estimate.toFixed(2))}
      </button>}
    </fieldset>}
    {changed && <p className="text-xs font-bold">Current bill before changes</p>}
    {[['Item total',bill.subtotal],['Delivery',bill.delivery],['Taxes and charges',bill.taxes],['To pay',bill.total]].map(([label,value]) =>
      <p key={label} className="flex justify-between border-t border-stone-100 py-3"><span>{label}</span><strong>₹{value}</strong></p>)}
    <fieldset disabled={busy} className="mt-5 space-y-4">
      {state.paymentBlocked ? <div className="rounded-xl bg-orange-50 p-4 text-sm">
        <p>Your cart is saved. Check the earlier UPI attempt before placing a new order.</p>
        <Link className="mt-3 block font-bold text-orange-900 underline" to="/payment">Review previous payment</Link>
      </div> : expired ? <p role="status">This bill expired. Refresh it to check the latest charges and choose payment again.</p> : changed || !bill.ready ? <p>{bill.groups.length ? 'Apply your required choices to review the final total.' : 'Swiggy could not verify available extras. Refresh the bill.'}</p> : bill.cash || bill.upi?.length ? <>
        <h2 className="font-bold">Choose payment method</h2>
        {(bill.upi ?? []).filter(m=>m.kind==='qr').map(paymentOption)}
        {scan && <p className="text-sm">Confirm the order below to display the QR. Scan it with your UPI app on another device.</p>}
        {bill.cash && paymentOption({key:'cash',label:'Cash on delivery'})}
        {appMethods.length>0 && <details open={!!method && !scan && method!=='cash'}>
          <summary className="cursor-pointer py-2 font-semibold">Pay with a UPI app on this device</summary>
          <div className="space-y-2">{appMethods.map(paymentOption)}</div>
        </details>}
        <label className="flex items-start gap-3 text-sm"><input className="mt-1" type="checkbox" disabled={!method} checked={approved} onChange={e => approve(e.target.checked)} />I confirm this order, delivery address and payment of ₹{bill.total}.</label>
        <button disabled={busy || !method || !approved || !!error} onClick={() => send('confirm')} className="w-full rounded-xl bg-swiggy p-4 font-bold disabled:opacity-50">{scan ? (busy?'Requesting QR…':'Place order & show UPI QR') : method && method !== 'cash' ? 'Order and pay by UPI' : 'Place real order'} · ₹{bill.total}</button>
      </> : <p>No supported payment method is available. Refresh the bill or check Swiggy.</p>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button onClick={() => send('review')} className="font-semibold text-orange-800">{busy ? 'Checking with Swiggy…' : 'Refresh bill'}</button>
    </fieldset>
  </section>
}
