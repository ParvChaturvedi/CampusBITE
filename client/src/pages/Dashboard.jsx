import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Dumbbell, Leaf, MapPin, Pencil, RefreshCw, Search, Target } from 'lucide-react'
import { api } from '../api'
import MealCard from '../components/meals/MealCard'
import { useApp } from '../store/useApp'
import { diets, goalLabels } from '../utils/profile'

const goals = {
  muscle: { icon: Dumbbell, note: 'Higher protein for your budget, then protein per 100 g.' },
  weight: { icon: Leaf, note: 'Lower calories per 100 g come first.' },
  balanced: { icon: Target, note: 'A more even energy split across protein, carbs and fat comes first.' },
}

function ProfileSummary({ profile }) {
  const Icon = goals[profile.goal].icon
  return <>
    <div className="mb-4 flex items-center justify-between gap-2">
      <h1 className="min-w-0 text-2xl font-extrabold tracking-tight break-words">Hi, {profile.name}</h1>
      <Link to="/onboarding" className="flex shrink-0 items-center gap-1 py-2 text-xs font-bold text-orange-800">
        <Pencil size={13} aria-hidden="true" /> Edit preferences
      </Link>
    </div>
    <section className="relative isolate overflow-hidden rounded-3xl bg-[#103e35] p-5 text-white">
      <div aria-hidden="true" className="absolute -top-16 -right-16 -z-10 size-48 rounded-full border-[24px] border-white/5 ring-[20px] ring-white/5" />
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 text-[10px] font-extrabold tracking-[0.16em] text-emerald-100">
            <span className="size-2 rounded-full bg-orange-400" /> FITNESS MODE
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight">{goalLabels[profile.goal]}</h2>
        </div>
        <span className="rounded-2xl bg-white/10 p-3 text-orange-200"><Icon aria-hidden="true" /></span>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/20 pt-3 text-sm font-semibold">
        <span>{diets[profile.diet]}</span><span>Up to ₹{profile.budget} per meal</span>
      </div>
      {(profile.kcal || profile.protein) && <p className="mt-1 text-xs text-emerald-100">
        {[profile.kcal && 'Max ' + profile.kcal + ' kcal', profile.protein && 'Min ' + profile.protein + ' g protein'].filter(Boolean).join(' · ')}
      </p>}
    </section>
  </>
}

function RecoveryCode() {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  async function reveal() {
    setError('')
    try { setCode((await api.profileCode()).code) }
    catch (err) { setError(err.message) }
  }
  return (
    <details className="mt-7 text-sm text-stone-600" onToggle={e => { if (!e.currentTarget.open) setCode('') }}>
      <summary className="cursor-pointer font-semibold">Private profile recovery code</summary>
      <p className="my-2">Save this in a password manager before disconnecting. Anyone with the code and a Swiggy Fit session can view and edit your preferences.</p>
      {code && <code className="mb-2 block select-all break-all">{code}</code>}
      <button className="underline" onClick={code ? () => setCode('') : reveal}>{code ? 'Hide code' : 'Show code'}</button>
      {error && <p role="alert">{error}</p>}
    </details>
  )
}

function Picks({ data, profile }) {
  const { meals, snacks, partial, refreshedAt } = data
  const card = meal => <MealCard key={JSON.stringify([meal.restaurantId ?? meal.restaurant, meal.id ?? meal.name])} meal={meal} />
  return <>
    <p className="mb-3 text-xs leading-5 text-stone-600">
      Swiggy menus · Updated {new Date(refreshedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · Prices exclude fees and extras.
    </p>
    {partial && <p role="status" className="mb-3 rounded-xl bg-orange-50 p-3 text-sm">Only some menus loaded.</p>}
    {data.cacheUnavailable && <p role="status" className="mb-3 text-sm">Saved nutrition estimates are unavailable. Ingredient filters may miss matches.</p>}
    {profile.allergies.length > 0 && <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm">
      Filtering keywords for {profile.allergies.join(', ')}. Confirm ingredients and cross-contact with the restaurant.
    </p>}
    {meals.length + snacks.length > 0 && <details className="text-xs leading-5 text-stone-600">
      <summary className="cursor-pointer font-semibold text-emerald-900">How we picked these</summary>
      <p>We searched nearby menus for your goal and filtered by diet, budget and excluded keywords. {goals[profile.goal].note}
        {' '}Dishes without comparable nutrition are ranked by price.
        {(profile.kcal || profile.protein) && ' Your targets adjust the order only for fixed portions with a listed weight.'}
      </p>
    </details>}
    {meals.length > 0 ? <ul className="divide-y divide-stone-200">{meals.map(card)}</ul> :
      <div className="mt-3 rounded-2xl bg-stone-50 p-4 text-sm">
        <strong>{partial ? 'No meal matches in the menus we could load.' : 'No matching meals in these searches.'}</strong>
        <p className="mt-1">Try another dish in Discover or review your ₹{profile.budget} budget. We skip dishes without a confirmed price.</p>
      </div>}
    {snacks.length > 0 && <section className="mt-4">
      <h2 className="text-xl font-extrabold tracking-tight">Smart snacks</h2>
      <ul className="mt-3 flex snap-x gap-3 overflow-x-auto pb-3 [&>li]:w-[91%] [&>li]:shrink-0 [&>li]:snap-start [&>li]:rounded-2xl [&>li]:border [&>li]:border-stone-200 [&>li]:px-3">
        {snacks.map(card)}
      </ul>
    </section>}
  </>
}

export default function Dashboard() {
  const profile = useApp(state => state.profile)
  const pendingPayment = useApp(state => state.pendingPayment)
  const [request, setRequest] = useState({})
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(true)
  const [wait, setWait] = useState(0)
  useEffect(() => {
    if (!data?.retryAfter) return
    const end = Date.now() + data.retryAfter * 1000
    const timer = setInterval(() => {
      const seconds = Math.max(0,Math.ceil((end-Date.now())/1000))
      setWait(seconds)
      if (!seconds) clearInterval(timer)
    },1000)
    return () => clearInterval(timer)
  },[data])

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const result = await api.home(request.addressId, controller.signal, request.refresh)
        if (controller.signal.aborted) return
        const recent = useApp.getState().recent
        useApp.setState({ profile: result.profile, recent: !result.addressId || recent?.page.addressId === result.addressId ? recent : null })
        setData(result)
        setWait(result.retryAfter ?? 0)
        if (result.menuError) setError(new Error(result.menuError))
      } catch (err) {
        if (!controller.signal.aborted) setError(err)
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
    }, 0)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [request])

  function refresh(addressId) {
    if (wait || busy) return
    setBusy(true)
    setError(null)
    setRequest({ addressId, refresh:true })
  }

  return (
    <section className="-mt-5 w-full min-w-0 self-start text-left">
      <ProfileSummary profile={profile} />
      <Link to="/diary" className="mt-3 flex justify-between rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-900">Meal diary <span>View daily totals →</span></Link>
      {pendingPayment && <Link to="/payment" className="mt-3 block rounded-xl bg-orange-50 p-3 font-bold text-orange-900">Check UPI payment →</Link>}
      {data?.addresses.length > 0 && <label className="mt-4 flex items-center gap-2 rounded-xl border border-stone-200 px-3 text-sm">
        <MapPin size={18} aria-hidden="true" className="shrink-0 text-orange-600" />
        <span className="shrink-0 text-stone-600">Deliver to</span>
        <select className="min-w-0 flex-1 truncate py-3 font-bold" disabled={busy || wait > 0}
          value={(busy ? request.addressId : data.addressId) ?? ''}
          onChange={event => refresh(event.target.value)}>
          <option value="" disabled>Choose an address</option>
          {data.addresses.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </label>}
      <div className="mt-6 flex items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold tracking-tight">Picked for you</h2>
        <button disabled={busy || wait > 0} onClick={() => refresh(error ? request.addressId : data?.addressId)}
          className="flex items-center gap-1 py-2 text-xs font-bold text-orange-800 disabled:opacity-60">
          <RefreshCw size={14} aria-hidden="true" className={busy ? 'motion-safe:animate-spin' : ''} /> {wait ? 'Paused' : 'Refresh'}
        </button>
      </div>
      {!busy && !error && (data?.cached || wait > 0) && <p className="mb-3 rounded-xl bg-orange-50 p-3 text-sm">
        {wait > 0 && 'Swiggy is limiting requests. '}{data?.cached && 'Showing recent results. Prices and availability may change.'}
      </p>}
      {busy ? <div role="status" className="space-y-3 text-sm text-stone-600">
        <p>Checking nearby Swiggy menus…</p>
        {[1, 2].map(n => <div key={n} className="flex items-center gap-4 py-4 motion-safe:animate-pulse">
          <div className="flex-1 space-y-3"><div className="h-4 rounded bg-stone-100" /><div className="h-3 w-2/3 rounded bg-stone-100" /></div>
          <div className="size-24 rounded-2xl bg-stone-100" />
        </div>)}
      </div> : error ? <div role="alert" className="mt-2 rounded-2xl bg-orange-50 p-4 text-sm">
        <p>{data?.retryAfter && data.menuError ? 'Swiggy is limiting requests. No saved matches are available for this search.' : error.message}</p>
        {data?.retryAfter > 0 && <Link to="/discover?saved=1" className="mt-3 block font-bold underline">Browse recent menus</Link>}
        {wait > 0 && <p className="mt-2 text-sm">Refresh unlocks in {wait}s. Swiggy may take longer to reconnect.</p>}
        {error.status === 401 ? <form method="post" action="/api/swiggy/connect">
          <button className="mt-3 font-semibold underline">Reconnect Swiggy</button>
        </form> : error.status === 409 ? <Link to="/onboarding" className="underline">Set preferences</Link> :
          !wait && <button className="mt-3 font-semibold underline" onClick={() => refresh(request.addressId)}>Retry</button>}
      </div> : !data.addressId ? <p className="text-sm text-stone-600">
        {data.addresses.length ? 'Choose a delivery address above to see nearby meals.' : 'Add a saved address in Swiggy, then refresh.'}
      </p> : <Picks data={data} profile={profile} />}
      <Link to="/discover" className="mt-5 flex items-center gap-2 rounded-2xl bg-orange-50 p-4 text-sm font-bold text-orange-900">
        <Search size={18} aria-hidden="true" /> Search all dishes <ArrowRight size={18} className="ml-auto" aria-hidden="true" />
      </Link>
      <RecoveryCode />
    </section>
  )
}
