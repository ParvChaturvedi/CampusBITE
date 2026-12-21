import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { api } from '../api'
import { resolveExtras } from '../utils/options'

export default function Cart() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [approved, approve] = useState(false)
  const [method, select] = useState('')
  const [draft, edit] = useState(null)
  const bill = state?.summary
  if (!bill) return <div>{state?.orderId && <h1 className="mb-4 text-xl font-bold">Order confirmed · {state.orderId}</h1>}<Link to="/home" className="underline">Return to Home</Link></div>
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
      const result = await api.checkout({ action, selection, quantity, token, method, variants:state.variants, extras:picks })
      if (result.payment) return navigate('/payment',{replace:true})
      select('')
      edit(null)
      navigate('/cart', { replace: true, state: result.orderId ? result : { selection, quantity, variants:state.variants, ...result } })
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <section className="w-full self-start text-left">
    <Link className="font-bold text-orange-800" to="/home">← Home</Link>
    <h1 className="mt-5 text-2xl font-black">Review your order</h1>
    <p className="my-4 rounded-2xl bg-orange-50 p-4 text-sm"><strong>Deliver to</strong><br />{bill.address}</p>
    <h2 className="font-bold">{bill.restaurant}</h2>
    <p>{bill.quantity} × {bill.name}</p>
    <p className="mb-4 text-sm text-stone-600">{[...bill.variants,...bill.addons].map(c => c.name).join(' · ')}</p>
    {bill.groups.length > 0 && <fieldset disabled={busy} className="mb-4 space-y-3 rounded-2xl bg-orange-50 p-4">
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
    <p className="text-sm">Swiggy payment options · {bill.methods.join(', ') || 'Unavailable'}</p>
    <fieldset disabled={busy} className="mt-5 space-y-4">
      {changed || !bill.ready ? <p>{bill.groups.length ? 'Apply your required choices to review the final total.' : 'Swiggy could not verify available extras. Refresh the bill.'}</p> : bill.cash || bill.upi?.length ? <>
        <h2 className="font-bold">Choose payment method</h2>
        {[...(bill.upi ?? []),...(bill.cash ? [{key:'cash',label:'Cash on delivery'}] : [])].map(m =>
          <label key={m.key} className="flex items-center gap-3 rounded-xl border border-stone-200 p-3 has-checked:bg-orange-50">
            <input type="radio" name="payment" checked={method===m.key} onChange={()=>{select(m.key);approve(false)}} />{m.label}
          </label>)}
        <label className="flex items-start gap-3 text-sm"><input className="mt-1" type="checkbox" disabled={!method} checked={approved} onChange={e => approve(e.target.checked)} />I confirm this order, delivery address and payment of ₹{bill.total}.</label>
        <button disabled={!method || !approved || !!error} onClick={() => send('confirm')} className="w-full rounded-xl bg-swiggy p-4 font-bold disabled:opacity-50">{method && method !== 'cash' ? 'Order and pay by UPI' : 'Place real order'} · ₹{bill.total}</button>
      </> : <p>No supported payment method is available. Refresh the bill or check Swiggy.</p>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button onClick={() => send('review')} className="font-semibold text-orange-800">{busy ? 'Checking with Swiggy…' : 'Refresh bill'}</button>
    </fieldset>
  </section>
}
