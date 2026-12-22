import { lazy, Suspense } from 'react'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useApp } from '../store/useApp'
import { goalLabels, diets, suggestionFor } from '../utils/profile'

const MealResults = lazy(() => import('../components/meals/MealResults'))

export default function Discover() {
  const [params] = useSearchParams()
  const saved = params.get('saved') === '1'
  return <SearchView key={String(saved)} saved={saved} />
}

function SearchView({saved}) {
  const { profile, recent: last, remember } = useApp()
  const {state}=useLocation()
  const recovery=!saved && state?.cartAddressId
  const recent = saved || recovery ? null : last
  const suggestion = suggestionFor(profile)
  const [addresses, setAddresses] = useState(null)
  const [items, setItems] = useState(recent?.items ?? null)
  const [page, setPage] = useState(recent?.page ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [wait, setWait] = useState(0)
  const [stale, setStale] = useState(recent?.page.stale ?? false)
  useEffect(() => {
    if (!error?.retryAfter) return
    const end = Date.now()+error.retryAfter*1000
    const timer = setInterval(()=>{
      const left = Math.max(0,Math.ceil((end-Date.now())/1000))
      setWait(left)
      if (!left) clearInterval(timer)
    },1000)
    return ()=>clearInterval(timer)
  },[error])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active ? (saved ? api.savedAddresses() : api.addresses()) : null).then(data => {
      if (active) setAddresses(data)
    }).catch(err => {
      if (active) { setWait(err.retryAfter ?? 0); setError(err) }
    })
    return () => { active = false }
  }, [attempt,saved])

  async function search(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    await load(form.get('query'), form.get('addressId'))
  }

  async function load(query, addressId, offset = 0) {
    setBusy(true)
    setError(null)
    if (!offset && (query !== page?.query || addressId !== page?.addressId)) setItems(null)
    try {
      const result = saved ? await api.savedSearch(query,addressId) : await api.search(query, addressId, offset)
      setStale(Boolean(result.stale))
      const meals = offset ? [...items, ...result.items] : result.items
      const next = { query, addressId, next: result.nextOffset, stale:Boolean(result.stale), asOf:result.asOf }
      setItems(meals)
      setPage(next)
      if (!saved) remember({ items: meals, page: next })
    } catch (err) {
      setWait(err.retryAfter ?? 0)
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="w-full min-w-0 self-start text-left">
      <h1 className="text-3xl font-extrabold tracking-tight">{saved ? 'Recent menus' : 'Discover'}</h1>
      <Link className="mt-3 block text-sm font-bold text-orange-800 underline" to={saved ? '/discover' : '/discover?saved=1'}>
        {saved ? 'Return to live search' : 'Browse recent menus'}
      </Link>
      <Link className="mt-2 block text-sm font-bold text-emerald-900" to="/diary">Log a meal →</Link>
      <Link to="/onboarding" className="mt-2 block text-sm font-semibold text-orange-800 underline">{goalLabels[profile.goal]} · {diets[profile.diet]} · ₹{profile.budget} · Edit</Link>
      <p className="mt-2 mb-5 text-sm text-gray-600">{saved ? 'Browse dishes loaded in this session over the past hour. Prices may have changed. Use live search to order.' : items ? 'Based on your last search. Search again to refresh prices and availability.' : 'Choose an address and search to find meals that fit your preferences.'}</p>
      {profile.allergies.length > 0 && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm">Allergy keywords filtered. Ingredients and cross-contact are unverified. Check with the restaurant before ordering.</p>}
      {!addresses && !error && <p>Loading saved addresses…</p>}
      {addresses?.length === 0 && <p>{saved ? 'No menus saved yet. They will appear here after a successful live search.' : 'Add a delivery address in Swiggy, then reload.'}</p>}
      {error?.status !== 401 && (!saved || addresses?.length > 0) && (
        <form onSubmit={search} onChange={event => { if(event.target.name === 'addressId') setItems(null) }}>
          <fieldset disabled={busy} className="grid min-w-0 gap-3 text-sm font-semibold">
            <label htmlFor="address">Deliver to</label>
            <select key={addresses ? 'loaded' : 'waiting'} disabled={!addresses?.length} id="address" name="addressId" required defaultValue={page?.addressId ?? (recovery ? addresses?.find(a=>a.id===recovery)?.id : addresses?.find(a => a.selected)?.id) ?? ''} className="w-full rounded-xl border border-gray-300 p-3">
              <option disabled value="">Choose an address</option>
              {addresses?.map(a => <option key={a.id} value={a.id}>{a.label}{saved && ' · '+a.count+' dishes'}</option>)}
            </select>
            <label htmlFor="dish">Dish</label>
            <input id="dish" name="query" required={!saved} maxLength={100} defaultValue={page?.query ?? (recovery ? state.dish?.slice(0,100) : '')} placeholder={saved ? 'Leave blank to show all dishes' : suggestion ? 'Try ' + suggestion : 'Search dishes'} className="w-full rounded-xl border border-gray-300 p-3" />
            <button disabled={!addresses?.length || wait>0} className="cursor-pointer rounded-xl bg-swiggy p-3 font-bold disabled:opacity-60">{wait ? 'Retry in '+wait+'s' : busy ? 'Searching…' : saved ? 'Search recent menus' : 'Search meals'}</button>
          </fieldset>
        </form>
      )}
      {error && (
        <div role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-orange-950">
          <p>{error.status===429 ? (error.limitedAt==='connection' ? 'Swiggy limited new connections.' :
            error.limitedAt==='authorization' ? 'Swiggy limited sign-in requests.' :
            addresses ? 'Swiggy paused menu searches.' : 'Swiggy paused address loading. Your dish entry will stay here.') : error.message}</p>
          {error.status === 401 ? (
            <form method="post" action="/api/swiggy/connect">
              <button className="mt-3 rounded-xl bg-swiggy px-4 py-2 font-bold">Reconnect Swiggy</button>
            </form>
          ) : !addresses && (
            <button disabled={wait>0} className="mt-3 underline disabled:opacity-50" onClick={() => {
              setError(null)
              setAttempt(n => n + 1)
            }}>Retry addresses</button>
          )}
        </div>
      )}
      {busy && !items && <div aria-label="Loading dishes" role="status" className="mt-5 space-y-4 motion-safe:animate-pulse">
        {[1, 2, 3].map(n => <div key={n} className="h-24 rounded-2xl bg-gray-100" />)}
      </div>}
      {items?.length === 0 && !page?.next && <p className="mt-5">No matching dishes. Try another search.</p>}
      {items && <p className="mt-4 text-sm">Results for <strong>{page.query || 'all dishes'}</strong>{stale && ' · Saved menu'}{page.asOf && ' · ' + new Date(page.asOf).toLocaleTimeString()}</p>}
      {items && (items.length > 0 || page?.next != null) && <Suspense fallback={<p>Loading nutrition references…</p>}><MealResults
        items={items} profile={profile} busy={busy || wait>0} more={page.next !== null}
        loadMore={() => load(page.query, page.addressId, page.next)}
      /></Suspense>}
    </section>
  )
}
