import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import Nutrition from '../components/meals/Nutrition'
import { api } from '../api'
import { resolveVariants } from '../utils/options'

export default function MealDetail() {
  const meal = useLocation().state?.meal
  const navigate = useNavigate()
  const [quantity, setQuantity] = useState(1)
  const [variants, choose] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!meal) return <Link to="/discover">Search again to open a meal</Link>
  const groups = meal.options?.groups ?? []
  const selection = resolveVariants(meal.options ?? {groups}, variants, meal.priceInr)
  async function submit(action) {
    setBusy(true)
    try {
      const input = { selection: meal.selection, quantity, variants }
      const result = await api.checkout({ ...input, action })
      if (result.payment) return navigate('/payment')
      navigate('/cart', { state: { ...input, ...result } })
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <section className="w-full self-start text-left">
    <button onClick={() => navigate(-1)} className="mb-5 font-bold text-orange-800">← Back to meals</button>
    {meal.imageUrl && <img src={meal.imageUrl} alt="" referrerPolicy="no-referrer" className="mb-5 aspect-video w-full rounded-3xl object-cover" />}
    <h1 className="text-2xl font-black">{meal.name}</h1>
    <p className="mt-1 text-stone-600">{meal.restaurant} {meal.rating && ' · ★ ' + meal.rating}</p>
    {meal.priceInr && <strong className="mt-3 block text-xl">₹{selection?.amount ?? meal.priceInr} {selection?.amount ? 'each' : 'menu price'}</strong>}
    <p className="mt-2 text-sm text-green-800">{meal.reason}</p>
    <Nutrition nutrition={meal.nutrition} range={meal.range} status="Nutrition unavailable" />
    <Link to="/diary" state={{meal}} className="mt-4 block rounded-xl bg-emerald-50 p-3 text-center font-bold text-emerald-900">Log what I ate</Link>
    {meal.restaurant && <Link to="/together" state={{restaurant:meal.restaurant}} className="mt-3 block text-sm font-bold text-orange-800">Plan a pickup together →</Link>}
    {meal.ingredients?.length > 0 && <p className="mt-3 text-sm">Possible ingredients estimated by AI · {meal.ingredients.join(', ')}. Confirm allergens with the restaurant.</p>}
    {!meal.selection ? <div className="mt-6 rounded-xl bg-orange-50 p-4">
      <p>{meal.savedOnly ? 'Saved menu item. Search again when Swiggy reconnects to check the price and order.' : meal.customizable ? 'We couldn’t verify a standard version without required choices. Choose your options in Swiggy.' : 'This meal is unavailable for checkout here.'}</p>
      <Link className="mt-3 block font-bold text-orange-800" to="/discover">Find another dish</Link>
    </div> :
      <fieldset disabled={busy} className="mt-6 space-y-4">
        {meal.customizable && <p className="rounded-xl bg-orange-50 p-3 text-sm">Nutrition covers the standard recipe. {meal.options?.extras && 'Choose available extras in your cart after adding this dish.'}</p>}
        {groups.map((g,i) => {
          const choices = g.choices.filter(c => !c.requires || variants[groups.findIndex(p => p.id === c.requires[0])] === c.requires[1])
          return <fieldset key={g.id} disabled={i > variants.length} className="rounded-2xl border border-stone-200 p-4 disabled:opacity-50">
            <legend className="px-1 font-bold">{g.name} · Choose one</legend>
            {choices.map(c => <label key={c.id} className="flex items-center gap-3 py-2 text-sm">
              <input type="radio" className="accent-orange-600" name={g.id} checked={variants[i] === c.id}
                onChange={() => { choose([...variants.slice(0,i),c.id]); setError('') }} />
              <span className="flex-1">{c.name}{c.veg === false && ' · Non-veg'}</span>
              {c.price != null && <strong>{meal.options.model === 'additive' && '+'}₹{c.price}</strong>}
            </label>)}
            {!choices.length && <p className="text-sm">Choose a compatible option above.</p>}
          </fieldset>
        })}
        <label className="flex items-center justify-between font-bold">Quantity
          <select className="rounded-xl border border-stone-200 px-4 py-2" value={quantity} onChange={e => setQuantity(Number(e.target.value))}>
            {Array.from({length:10},(_,i) => <option key={i}>{i+1}</option>)}
          </select>
        </label>
        <p className="text-sm text-stone-600">Adds to your real Swiggy cart only if empty. Review delivery fees and taxes before placing the order.</p>
        {quantity > 1 && meal.customizable && <p className="text-sm">All {quantity} portions will have the same choices and extras.</p>}
        <button disabled={!selection} onClick={() => submit('add')} className="w-full rounded-xl bg-swiggy p-4 font-bold disabled:opacity-50">{busy ? 'Checking cart…' : !selection ? 'Choose your options' : 'Add to Swiggy cart' + (selection.amount == null ? '' : ' · ₹' + (selection.amount * quantity).toFixed(2))}</button>
        <button disabled={!selection} className="w-full text-sm font-bold text-orange-800" onClick={() => submit('review')}>Already added this quantity? Review cart</button>
      </fieldset>}
    {error && <p role="alert" className="mt-3 text-red-800">{error}</p>}
  </section>
}
