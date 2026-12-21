import { menuOptions } from '../../../client/src/utils/options.js'

const text = value => typeof value === 'string' && value.trim() ? value.trim() : null
const id = value => Number.isSafeInteger(value) ? String(value) : text(value)

// Never guess from a price threshold. Compare with explicitly labelled amounts
// on matching dish lines only. Conflicting evidence leaves the unit unresolved.
function priceDivisor(items, content) {
  if (process.env.SWIGGY_PRICE_UNIT === 'paise') return 100
  if (process.env.SWIGGY_PRICE_UNIT === 'rupees') return 1
  const evidence = new Set()
  const lines = (content ?? []).filter(block => block.type === 'text')
    .flatMap(block => block.text.toLowerCase().split(/\r?\n/))
  for (const item of items) {
    if (!Number.isFinite(item.price) || item.price <= 0) continue
    for (const line of lines) {
      if (!line.includes(item.name.toLowerCase())) continue
      const prices = [...line.matchAll(/(?:₹|\binr\b|\brs\.?)\s*([\d,]+(?:\.\d+)?)/g)]
      if (prices.length !== 1) continue
      const rupees = Number(prices[0][1].replaceAll(',', ''))
      if (item.price === rupees) evidence.add(1)
      if (item.price / 100 === rupees) evidence.add(100)
    }
  }
  return evidence.size === 1 ? [...evidence][0] : null
}

function imageUrl(value) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch { /* Missing or malformed menu image. */ }
  return null
}

// Public meal schema. Private MCP metadata and raw tool content stay on the server.
export function normalizeMeals(rows, content) {
  const items = rows.filter(item => text(item?.name))
  const divisor = priceDivisor(items, content)
  return items.map(item => {
    const rating = Number(item.rating)
    const price = item.price
    const hasVariants = item.hasVariants === true || Boolean(item.variations?.length || item.variantsV2?.length)
    const hasExtras = item.hasAddons === true || Boolean(item.addons?.length)
    let options = null
    if (divisor && (hasVariants || hasExtras)) {
      try { options = menuOptions(item, divisor) }
      catch { console.warn('Skipping malformed menu options') }
    }
    return {
      id: id(item.menu_item_id),
      restaurantId: id(item.restaurant_id),
      restaurant: text(item.restaurant_name),
      name: text(item.name),
      priceInr: divisor && Number.isFinite(price) && price > 0 ? price / divisor : null,
      imageUrl: imageUrl(item.imageUrl),
      rating: rating > 0 && rating <= 5 ? rating : null,
      veg: typeof item.isVeg === 'boolean' ? item.isVeg : null,
      available: item.inStock === 1 ? true : item.inStock === 0 ? false : null,
      bestseller: item.isBestseller === true,
      customizable: hasVariants || hasExtras,
      options,
    }
  })
}
