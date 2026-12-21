import records from './publishedNutrition.json' with { type: 'json' }

const key = ({ restaurant, name }) => JSON.stringify([
  restaurant?.toLowerCase().replace(/['’\s]/g, ''),
  name.trim().toLowerCase().replace(/\s+/g, ' '),
])
const published = new Map(records.map(record => [key(record), record]))

export function restaurantNutrition(meal) {
  const row = published.get(key(meal))
  return row ? { ...row, grams: null, value: null } : null
}
