const format = number => Number(number.toFixed(1))

const interval = ([low, high]) => low === high ? low : low + '–' + high

export default function Nutrition({ nutrition: n, range, swap, goal, status }) {
  if (!n && range) return (
    <div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-stone-800">
      <div className="flex flex-wrap justify-between gap-1">
        <strong>Gemini estimate · per 100 g</strong>
        <span>{interval(range.kcal)} kcal</span>
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-2">
        <strong>{interval(range.protein)} g protein</strong>
        <span>{interval(range.carbs)} g carbs</span>
        <span>{interval(range.fat)} g fat</span>
      </div>
      <p className="mt-2 leading-5">Based on two possible preparations. Actual values may fall outside this range. Excluded from rankings.</p>
    </div>
  )
  if (!n) return <p className="mt-2 text-xs text-gray-600">{status}</p>
  const alternative = swap?.nutrition
  return (
    <div className="mt-3 rounded-xl bg-stone-50 p-3 text-xs text-stone-700">
      <div className="flex flex-wrap justify-between gap-1">
        <strong>{n.sourceUrl ? 'Restaurant published' : n.assisted ? 'AI-assisted estimate' : 'Database estimate'} · {n.grams ? n.grams + ' g portion' : 'per 100 g'}</strong>
        <span>{n.sourceUrl ? format(n.kcal) : Math.round(n.kcal)} kcal</span>
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-2">
        <span className="font-semibold text-green-800">{format(n.protein)} g protein</span>
        <span>{format(n.carbs)} g carbs</span>
        <span>{format(n.fat)} g fat</span>
      </div>
      {n.pieces && <p className="mt-2">Weight unknown for {n.pieces} {n.pieces === 1 ? 'piece' : 'pieces'}. Values are per 100 g only.</p>}
      {n.value != null && <p className="mt-2 font-semibold">{format(n.value)} g protein per ₹100</p>}
      {n.sourceUrl ? <p className="mt-2 leading-5">
        <a href={n.sourceUrl} className="underline" target="_blank" rel="noreferrer">{n.restaurant} nutrition information</a>
        {' '}for the standard recipe. Serving weight unknown. Extras may change these values.
      </p> : <details className="mt-2">
        <summary className="cursor-pointer font-medium underline">How we estimated this</summary>
        <p className="mt-2 leading-5">
          <a className="underline" href="https://www.anuvaad.org.in/indian-nutrient-databank/" target="_blank" rel="noreferrer">Indian Nutrient Databank</a>
          {' · '}{n.recipe} ({n.code}). {n.grams ? 'Scaled to the weight in the menu name.' : 'Serving weight unknown. Values are for 100 g only.'}
          {' '}Restaurant ingredients and preparation may differ. Do not use this estimate to check allergens.
        </p>
      </details>}
      {swap && <div className="mt-3 border-t border-stone-200 pt-2 leading-5">
        <strong>Compare with {swap.name}</strong> · {swap.restaurant}
        <p>{goal === 'value' ? format(alternative.value) + ' g protein per ₹100'
          : goal === 'energy' ? Math.round(alternative.kcal * 100 / (alternative.grams ?? 100)) + ' kcal per 100 g'
          : format(alternative.protein * 100 / (alternative.grams ?? 100)) + ' g protein per 100 g'}</p>
      </div>}
    </div>
  )
}
