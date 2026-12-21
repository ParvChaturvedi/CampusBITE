import Nutrition from './Nutrition'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { Star, Utensils } from 'lucide-react'

const money = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
})

export default function MealCard({ meal, swap, goal, status }) {
  const [failed, setFailed] = useState(false)
  return (
    <li className="py-5">
      <div className="flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {meal.veg !== null && <span className={meal.veg ? 'text-green-800' : 'text-red-800'}>
            {meal.veg ? 'Vegetarian' : 'Non-veg'}
          </span>}
          {meal.bestseller && <span className="text-orange-700">Bestseller</span>}
        </div>
        <h3 className="mt-1 text-lg leading-tight font-bold break-words">{meal.name}</h3>
        <p className="mt-1 text-sm break-words text-gray-600">{meal.restaurant}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {meal.priceInr !== null && <strong>{money.format(meal.priceInr)}</strong>}
          {meal.rating && <span className="inline-flex items-center gap-1 text-sm font-semibold text-green-800">
            <Star size={14} fill="currentColor" aria-hidden="true" />{meal.rating}/5
          </span>}
        </div>
        {meal.selection ? <p className="text-xs font-medium text-green-800">{meal.customizable ? 'Customize here' : 'Checkout here'}</p>
          : meal.customizable && <p className="text-xs text-gray-500">Customize in Swiggy</p>}
        {meal.available === false && <p className="text-sm font-semibold text-red-700">Out of stock</p>}
      </div>
      <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-orange-50 text-orange-600 sm:size-28">
        {meal.imageUrl && !failed
          ? <img src={meal.imageUrl} referrerPolicy="no-referrer" loading="lazy" alt="" className="size-full object-cover" onError={() => setFailed(true)} />
          : <Utensils aria-hidden="true" />}
      </div>
      </div>
      {meal.reason && <p className="mt-3 text-xs font-semibold text-green-800">{meal.reason}</p>}
      <Nutrition nutrition={meal.nutrition} range={meal.range} swap={swap} goal={goal} status={status} />
      {meal.ingredients?.length > 0 && <details className="mt-2 text-xs text-stone-700">
        <summary className="cursor-pointer font-semibold">Possible ingredients · AI suggestion</summary>
        <p className="mt-1">{meal.ingredients.join(', ')}. Unverified and incomplete. Always check allergens with the restaurant.</p>
      </details>}
      {meal.id && <Link className="mt-3 inline-block text-sm font-bold text-orange-800" state={{ meal }} to={'/meal/' + encodeURIComponent(meal.id)}>View meal →</Link>}
    </li>
  )
}

