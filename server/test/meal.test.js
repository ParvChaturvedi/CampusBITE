import test from 'node:test'
import assert from 'node:assert/strict'
import { readMenuPage } from '../src/mcp/results.js'

const item = { name: 'Paneer Tikka', menu_item_id: '19', restaurant_id: 2, isVeg: true, rating: '4.2', inStock: 1 }
const summary = [{ type: 'text', text: 'Paneer Tikka ₹179' }]

test('normalizes both price units and retains pagination and IDs', () => {
  for (const price of [179, 17900]) {
    const page = readMenuPage({ structuredContent: { success: true, data: {
      items: [{ ...item, price }], nextOffset: 10, hasMore: true,
    } }, content: summary })
    assert.equal(page.nextOffset, 10)
    assert.equal(page.items[0].priceInr, 179)
    assert.equal(page.items[0].restaurantId, '2')
    assert.equal(page.items[0].rating, 4.2)
    assert.equal(page.items[0].veg, true)
  }
})

test('unknown price units and stock remain unknown, unsafe images rejected', () => {
  const page = readMenuPage({ structuredContent: { items: [
    { name: 'Rice', price: 7500, imageUrl: 'javascript:void(0)' },
    { name: 'Soup', inStock: 0, isVeg: false },
  ], nextOffset: 10 } }, 10)
  assert.equal(page.nextOffset, null)
  assert.equal(page.items[0].available, null)
  assert.equal(page.items[0].priceInr, null)
  assert.equal(page.items[0].imageUrl, null)
  assert.equal(page.items[1].available, false)
  assert.equal(page.items[1].veg, false)
})
