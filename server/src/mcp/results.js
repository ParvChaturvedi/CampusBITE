// Food tools can return the payload directly or inside a success/data envelope.
export function readFoodResult(result, field) {
  const payload = result.structuredContent
  if (result.isError || payload?.success === false || payload?.error) {
    throw Object.assign(new Error('Swiggy rejected the tool call'), { code: 'TOOL_FAILED' })
  }
  const rows = payload?.[field] ?? payload?.data?.[field]
  if (!Array.isArray(rows)) {
    throw Object.assign(new Error('Unexpected Swiggy response'), { code: 'INVALID_RESULT' })
  }
  const page = Array.isArray(payload[field]) ? payload : payload.data
  if (field === 'addresses' && (page.hasMore || page.total > rows.length || page.pagination?.total > rows.length)) {
    return { addresses: rows, hasMore: true }
  }
  return { [field]: rows }
}
import { normalizeMeals } from '../models/meal.js'

export function readMenuPage(result, offset = 0) {
  const { items } = readFoodResult(result, 'items')
  const payload = result.structuredContent
  const page = Array.isArray(payload.items) ? payload : payload.data
  const next = page.nextOffset
  return {
    items: normalizeMeals(items, result.content),
    nextOffset: page.hasMore !== false && Number.isSafeInteger(next) && next > offset ? next : null,
  }
}
