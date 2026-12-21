import recipes from './indb.json' with { type: 'json' }

// INDB Nutrient Data, per 100 g. Ambiguous recipe names stay unmatched.
const key = name => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const index = new Map()
function register(name, row) {
  const k = key(name)
  if (k) index.set(k, index.has(k) && index.get(k) !== row ? null : row)
}
for (const row of recipes) {
  const name = row[1]
  register(name, row)
  const alternate = name.match(/^([^()]+)\(([^()]+)\)$/)
  if (alternate && !/^(fried|boiled|raw|cooked|dry|steamed|toasted)$/i.test(alternate[2])) {
    register(alternate[1], row)
    if (alternate[2].trim().includes(' ')) register(alternate[2], row)
  }
}
for (const [alias, original] of Object.entries({
  'paneer tikka': 'Paneer shaslik/tikka',
  'veg biryani': 'Vegetable biryani/biriyani',
  'vegetable biryani': 'Vegetable biryani/biriyani',
  'mutton biryani': 'Mutton biryani/biriyani',
  'paneer butter masala': 'Paneer in butter sauce',
  'kadai paneer': 'Kadhai Paneer',
  'paneer paratha': 'Paneer parantha/paratha',
})) {
  const row = index.get(key(original))
  if (row) register(alias, row)
}

export function dishName(title) {
  return title.trim().replace(/\s*(?:[-–([]\s*)?pack of [1-9]\d?\s*[)\]]?$/i, '').trim()
}

export function estimate(meal, reference) {
  const title = dishName(meal.name)
  const match = title.match(/^(.+?)\s*(?:[-–]\s*)?[([]?\s*(\d+(?:\.\d+)?)\s*(kg|g|gms?|grams?)\s*[)\]]?$/i)
  const grams = match ? Number(match[2]) * (match[3].toLowerCase() === 'kg' ? 1000 : 1) : null
  // A count identifies the pack, but gives no weight for scaling the recipe.
  const pieces = !match && meal.name.trim().match(/^(.+?)(?:\s*[-–([]\s*|\s+)([1-9]\d{0,2})\s*(?:pcs?|pieces?)\.?\s*[)\]]?$/i)
  const name = match ? match[1] : pieces ? pieces[1] : title
  if (/[+&/\d]/.test(name) || (match && !(grams > 0 && grams <= 5000))) return null
  const row = index.get(key(reference || name))
  if (!row) return null
  const [code, recipe, kcal, protein, carbs, fat] = row
  const weight = title === meal.name.trim() ? grams : null
  const scale = (weight ?? 100) / 100
  return {
    code, recipe, grams: weight, assisted: Boolean(reference), pieces: pieces ? Number(pieces[2]) : null,
    kcal: kcal * scale, protein: protein * scale,
    carbs: carbs * scale, fat: fat * scale,
    value: weight && meal.priceInr > 0 && !meal.customizable
      ? protein * scale * 100 / meal.priceInr : null,
  }
}

export const goals = {
  relevance: 'Swiggy order',
  protein: 'More protein per 100 g',
  energy: 'Fewer calories per 100 g',
  value: 'More protein per ₹100',
}

export function score(meal, goal) {
  const n = meal.nutrition
  if (!n || meal.available === false) return null
  if (goal === 'value') return n.value
  if (goal === 'protein') return n.protein * 100 / (n.grams ?? 100)
  if (goal === 'energy') return -n.kcal * 100 / (n.grams ?? 100)
  return null
}

export function rank(items, goal) {
  if (goal === 'relevance') return items
  return [...items].sort((a, b) => (score(b, goal) ?? -Infinity) - (score(a, goal) ?? -Infinity))
}

// Build the best confirmed in-stock option for each diet once per result set.
export function comparisons(ranked, goal) {
  const best = new Map()
  for (const meal of ranked) {
    if (meal.available === true && typeof meal.veg === 'boolean' &&
        score(meal, goal) !== null && !best.has(meal.veg)) best.set(meal.veg, meal)
  }
  return meal => {
    const other = best.get(meal.veg)
    const base = score(meal, goal)
    if (!other || base === null || score(other, goal) <= base + 0.05) return null
    return other
  }
}
