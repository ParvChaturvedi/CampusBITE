import { estimate, goals, rank, comparisons, score } from '../../utils/nutrition'
import { useEffect, useMemo, useState } from 'react'
import MealCard from './MealCard'
import { api } from '../../api'
import { restaurantNutrition } from '../../utils/restaurantNutrition'
import { personalize, allowed, goalLabels } from '../../utils/profile'
import { Link } from 'react-router-dom'

export default function MealResults({ items, profile, more, busy, loadMore }) {
  const [goal, setGoal] = useState('personal')
  const [matches, setMatches] = useState(() => new Map())
  const [matching, setMatching] = useState(false)
  const [message, setMessage] = useState('')
  const [enabled, setEnabled] = useState(() => sessionStorage.getItem('fit-ai') === 'on')
  const [paused, setPaused] = useState(false)
  const meals = useMemo(() => items.filter(item => allowed(item, profile)).map(item => {
    const published = restaurantNutrition(item)
    if (published) return { ...item, nutrition: published }
    const match = matches.get(item.name)
    return { ...item, ingredients: match?.ingredients, range: match?.range, nutrition: estimate(item, match?.reference) }
  }), [items, matches, profile])
  const queue = useMemo(() => [...new Set(meals.filter(m => !m.nutrition && !matches.has(m.name) && m.name.length <= 300)
    .map(m => m.name))], [meals, matches])
  const pending = useMemo(() => queue.slice(0, 10), [queue])

  function status(name) {
    const match = matches.get(name)
    if (match?.reason === 'unclear') return 'The dish name alone is too vague to estimate nutrition.'
    if (match?.reason === 'invalid') return 'Gemini returned an inconsistent estimate. Values withheld.'
    if (name.length > 300) return 'Menu description exceeds the 300-character limit.'
    if (!enabled) return 'No database match. Enable Gemini above to check this dish.'
    if (paused) return 'Estimation paused. Use Retry above to continue.'
    return matching && pending.includes(name) ? 'Estimating nutrition…' : 'Queued for nutrition estimates…'
  }

  useEffect(() => {
    if (!enabled || paused || !pending.length || matching) return
    const timer = setTimeout(async () => {
      setMatching(true)
      setMessage('')
      try {
        const { results, warning } = await api.nutrition(pending)
        setMatches(previous => new Map([...previous, ...results.map(row => [row.name, row])]))
        if (warning || results.length < pending.length) {
          setMessage(`Processed ${results.length} of ${pending.length} dishes. ${warning || 'Some results were missing.'}`)
          setPaused(true)
        }
      } catch (error) {
        setMessage(error.message)
        setPaused(true)
      } finally {
        setMatching(false)
      }
    }, matches.size ? 3100 : 300)
    return () => clearTimeout(timer)
  }, [enabled, paused, pending, matching, matches.size])
  const [veg, setVeg] = useState(false)
  const [budget, setBudget] = useState('')
  const [stock, setStock] = useState(false)
  const [checkoutOnly, setCheckoutOnly] = useState(false)
  const priced = items.some(item => item.priceInr !== null)
  const suitable = personalize(meals, profile)
  const filtered = (goal === 'personal' ? suitable : meals.filter(item => allowed(item, profile))).filter(item =>
    (!checkoutOnly || item.selection) && (!veg || item.veg === true) && (!stock || item.available === true) &&
    (!budget || (item.priceInr !== null && item.priceInr <= Number(budget))))
  const visible = goal === 'personal' ? filtered : rank(filtered, goal)
  const swapFor = comparisons(visible, goal)
  const rankedCount = visible.filter(item => score(item, goal) !== null).length
  const chip = 'cursor-pointer rounded-full border border-gray-200 px-3 py-2 aria-pressed:border-green-700 aria-pressed:bg-green-50 aria-pressed:text-green-900'
  return (
    <div className="mt-6">
      <div className="flex flex-wrap gap-2 text-xs font-semibold">
        <button className={chip} aria-pressed={checkoutOnly} onClick={() => setCheckoutOnly(!checkoutOnly)}>Checkout here</button>
        {profile.diet !== 'veg' && <button className={chip} aria-pressed={veg} onClick={() => setVeg(!veg)}>Veg only</button>}
        <button className={chip} aria-pressed={stock} onClick={() => setStock(!stock)}>In stock</button>
        {priced && <select aria-label="Maximum menu price" value={budget} onChange={e => setBudget(e.target.value)} className="rounded-full border border-gray-200 px-2 py-2">
          <option value="">Up to ₹{profile.budget}</option>
          {[100, 150, 200, 250].filter(n => n < profile.budget).map(n => <option key={n} value={n}>Up to ₹{n}</option>)}
        </select>}
      </div>
      {(pending.length > 0 || enabled) && <div className="mt-4 rounded-xl bg-orange-50 p-3">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={enabled} onChange={event => {
            const on = event.target.checked
            setEnabled(on)
            setPaused(false)
            setMessage('')
            sessionStorage.setItem('fit-ai', on ? 'on' : 'off')
          }} />
          Auto-estimate missing nutrition with Gemini
        </label>
        <p className="mt-1 text-xs text-stone-700">For this tab, send unmatched dish names and recipe options to Google. Uses API quota.</p>
        {enabled && !paused && queue.length > 0 && <p role="status" className="mt-1 text-xs">{queue.length} dish names remaining</p>}
      </div>}
      {message && enabled && <p role="status" className="mt-2 text-sm">{message} <button className="underline" onClick={() => setPaused(false)}>Retry</button></p>}
      <label className="mt-4 block text-sm font-semibold">Rank meals by
        <select className="mt-2 w-full rounded-xl border border-gray-200 p-3" value={goal} onChange={e => setGoal(e.target.value)}>
          <option value="personal">For you · {goalLabels[profile.goal]}</option>
          {Object.entries(goals).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        </select>
      </label>
      {goal === 'personal' && <p className="mt-2 text-xs leading-5 text-gray-600">Your diet, exclusions and budget apply to every sort. Per-meal targets prioritize fixed portions with known weights.</p>}
      {goal !== 'personal' && goal !== 'relevance' && <p className="mt-2 text-xs leading-5 text-gray-600">
        {goal === 'value' ? 'Requires a listed weight and price with no customization. ' : 'Compared per 100 g. '}
        {rankedCount} ranked. Unranked dishes appear last. Comparisons use loaded results.
      </p>}
      <h2 className="mt-5 font-bold">{visible.length} of {items.length} dishes shown</h2>
      <p className="mt-1 text-xs text-gray-600">{priced
        ? 'Menu prices exclude fees and extras. Budget filters skip unpriced dishes.'
        : 'Menu prices could not be verified for these dishes.'}</p>
      {!suitable.length && <p className="mt-4 text-sm">No loaded dishes fit your preferences. Try another search or <Link to="/onboarding" className="underline">edit preferences</Link>.</p>}
      {suitable.length > 0 && !visible.length && <button className="mt-4 font-semibold text-orange-800" onClick={() => {
        setVeg(false)
        setStock(false)
        setCheckoutOnly(false)
        setBudget('')
      }}>No matches · Clear filters</button>}
      <ul className="divide-y divide-gray-200">
        {visible.map((meal, i) => <MealCard key={JSON.stringify([meal.restaurantId, meal.id, meal.imageUrl, i])} meal={meal} goal={goal} swap={swapFor(meal)} status={status(meal.name)} />)}
      </ul>
      {more && <button disabled={busy} className="w-full rounded-xl bg-orange-50 p-3 font-semibold text-orange-800" onClick={loadMore}>
        {busy ? 'Loading…' : 'Load more dishes'}
      </button>}
    </div>
  )
}


