import { useState } from 'react'
import { api } from '../api'
import { ArrowLeft, Check, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../store/useApp'
import { allergens, diets, goalLabels } from '../utils/profile'
import Preview from '../components/common/Preview'

const titles = ['What’s your goal?', 'What do you eat?', 'Anything to avoid?', 'Set a meal budget', 'Set per-meal targets', 'What should we call you?']
const notes = {
  muscle: 'Prioritize protein per ₹100 when portion prices are known, then protein per 100 g.',
  weight: 'Compare meals by fewer calories per 100 g.',
  balanced: 'Prefer a more even split of energy from protein, carbs and fat.',
  veg: 'Show dishes marked vegetarian.',
  mixed: 'Include vegetarian and non-vegetarian dishes.',
  egg: 'Include vegetarian dishes and dishes named for eggs. Hide named meats.',
}
const field = 'mt-2 mb-4 w-full rounded-xl border border-stone-300 p-3 text-base font-normal'
const split = s => [...new Set(s.split(',').map(x => x.trim()).filter(Boolean))]

export default function Onboarding() {
  const { connected, profile, saveProfile } = useApp()
  const [step, setStep] = useState(0)
  const [data, setData] = useState(profile ?? { goal: '', diet: '', budget: 200, allergies: [], name: '', kcal: '', protein: '' })
  const [avoid, setAvoid] = useState(profile?.dislikes.join(', ') ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  async function restore() {
    setSaving(true)
    try {
      const restored = await api.restore(code.trim())
      useApp.setState({ profile: restored })
      navigate('/home', { replace: true })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }
  const update = patch => setData(old => ({ ...old, ...patch }))

  if (!connected) return (
    <Preview icon={UserRound} title="Find nearby meals" description="Connect Swiggy, then choose your fitness preferences.">
      <form method="post" action="/api/swiggy/connect">
        <button className="cursor-pointer">Connect Swiggy</button>
      </form>
    </Preview>
  )

  async function next(event) {
    event.preventDefault()
    setError('')
    const dislikes = split(avoid)
    if (step === 2 && (dislikes.length > 20 || dislikes.some(s => s.length > 40))) {
      return setError('Use up to 20 terms, each at most 40 characters.')
    }
    if (step < 5) return setStep(step + 1)
    setSaving(true)
    try {
      await saveProfile({ ...data, dislikes, kcal: Number(data.kcal) || null, protein: Number(data.protein) || null })
      navigate('/home', { replace: true })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }
  const choice = step === 0 ? 'goal' : 'diet'
  return (
    <form onSubmit={next} className="w-full min-w-0 self-start text-left text-sm">
      <div className="flex items-center justify-between font-semibold text-stone-600">
        <span>Step {step + 1} of 6</span>
        {profile && <Link className="underline" to="/home">Cancel editing</Link>}
      </div>
      <div className="mt-3 flex gap-1" aria-hidden="true">
        {titles.map((title,i) => <span key={title} className={'h-1.5 flex-1 rounded-full ' + (i <= step ? 'bg-swiggy' : 'bg-stone-100')} />)}
      </div>
      <h1 className="my-6 text-2xl font-extrabold tracking-tight">{titles[step]}</h1>
      {step < 2 && Object.entries(step === 0 ? goalLabels : diets).map(([id, label]) => (
        <button key={id} type="button" aria-pressed={data[choice] === id}
          className="mb-3 w-full cursor-pointer rounded-2xl border border-stone-200 p-4 text-left aria-pressed:border-swiggy aria-pressed:bg-orange-50"
          onClick={() => update({ [choice]: id })}>
          <strong className="flex justify-between text-base">{label}{data[choice] === id && <Check size={19} />}</strong>
          <span className="mt-1 block text-stone-600">{notes[id]}</span>
        </button>
      ))}
      {step === 2 && <>
        <strong>Allergies</strong>
        <div className="my-3 flex flex-wrap gap-2">{Object.keys(allergens).map(a => {
          const on = data.allergies.includes(a)
          return <button key={a} type="button" aria-pressed={on} className="rounded-full border border-stone-200 px-3 py-2 aria-pressed:border-orange-600 aria-pressed:bg-orange-50"
            onClick={() => update({ allergies: on ? data.allergies.filter(x => x !== a) : [...data.allergies, a] })}>{a}</button>
        })}</div>
        <label>Dislikes or other ingredients to avoid<input value={avoid} onChange={e => setAvoid(e.target.value)} className={field} placeholder="Onion, mushrooms" /></label>
        <p className="rounded-xl bg-amber-50 p-3">We hide keyword matches in dish names and suggested ingredients. Ingredients can be missing. Confirm allergens and cross-contact with the restaurant.</p>
      </>}
      {step === 3 && <>
        <label className="text-4xl font-bold">₹{data.budget}
          <input aria-label="Meal budget" type="range" className="mt-6 w-full accent-orange-600" min="80" max="300" step="5" value={data.budget} onChange={e => update({ budget: Number(e.target.value) })} />
        </label>
        <div className="flex justify-between"><span>₹80</span><span>₹300</span></div>
        <p className="mt-5">Hide meals above your limit or without a price. Fees and extras are separate.</p>
      </>}
      {step === 4 && <>
        <p className="mb-4">Optional. We prioritize meals that meet these targets when a fixed portion weight is available.</p>
        {['kcal','protein'].map(k => <label key={k}>{k === 'kcal' ? 'Maximum calories (kcal)' : 'Minimum protein (g)'}
          <input className={field} type="number" min="1" step="1" value={data[k] ?? ''} onChange={e => update({ [k]: e.target.value })} />
        </label>)}
        <button type="button" className="font-bold underline" onClick={() => { update({ kcal: '', protein: '' }); setStep(5) }}>Skip targets</button>
      </>}
      {step === 5 && <>
        <label>Display name<input required maxLength={40} className={field} value={data.name} onChange={e => update({ name: e.target.value })} placeholder="Your nickname" /></label>
        <p>Your preferences are saved in CampusBITE. Save your private recovery code from Home to restore them after signing in again.</p>
        <p className="mt-5 rounded-xl bg-orange-50 p-4 font-semibold">{goalLabels[data.goal]} · {diets[data.diet]} · Up to ₹{data.budget}</p>
      </>}
      {step === 0 && !profile && <details className="mt-5">
        <summary className="cursor-pointer font-semibold">Restore a saved profile</summary>
        <input type="password" autoComplete="off" aria-label="Private recovery code" placeholder="Private recovery code" className={field} value={code} onChange={e => setCode(e.target.value)} />
        <button type="button" disabled={saving || !code.trim()} onClick={restore} className="font-bold underline">Restore profile</button>
      </details>}
      {error && <p role="alert" className="mt-3 text-red-800">{error}</p>}
      <div className="mt-7 flex gap-3">
        {step > 0 && <button aria-label="Back" type="button" disabled={saving} className="rounded-xl border border-stone-200 px-4" onClick={() => { setError(''); setStep(step-1) }}><ArrowLeft size={20} /></button>}
        <button type="submit" disabled={saving || (step < 2 && !data[choice]) || (step === 5 && !data.name.trim())}
          className="flex-1 cursor-pointer rounded-xl bg-swiggy p-4 font-bold disabled:opacity-40">{step < 5 ? 'Continue' : saving ? 'Saving…' : 'Save preferences'}</button>
      </div>
    </form>
  )
}
