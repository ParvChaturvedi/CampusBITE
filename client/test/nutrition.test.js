import assert from 'node:assert/strict'
import test from 'node:test'
import { estimate, rank, comparisons } from '../src/utils/nutrition.js'
import { restaurantNutrition } from '../src/utils/restaurantNutrition.js'

test('published macros require the exact restaurant and dish', () => {
  const meal = { name: 'Paneer Tikka Stuffed Garlic Bread', restaurant: "La Pino'z Pizza" }
  const n = restaurantNutrition(meal)
  assert.equal(n.protein, 8.9)
  assert.equal(n.kcal, 331.6)
  assert.equal(n.value, null)
  assert.equal(n.grams, null)
  assert.equal(restaurantNutrition({ ...meal, restaurant: 'Other Pizza' }), null)
  assert.equal(restaurantNutrition({ ...meal, name: meal.name + ' Combo' }), null)
})

test('scales INDB dal makhani and calculates protein value only for known portions', () => {
  const n = estimate({ name: 'Dal Makhani (300 Gm)', priceInr: 150 })
  assert.equal(n.code, 'OSR139')
  assert.equal(n.grams, 300)
  assert.equal(n.protein.toFixed(2), '9.95')
  assert.equal(n.value.toFixed(2), '6.63')
  assert.equal(estimate({ name: 'Dal makhani', priceInr: 150 }).value, null)
  assert.equal(estimate({ name: 'Dal makhani 300g', priceInr: 150, customizable: true }).value, null)
})

test('piece counts preserve the reference without assuming a serving weight', () => {
  const plain = estimate({ name: 'Paneer tikka' })
  for (const name of ['Paneer Tikka (6 Pcs)', 'Paneer Tikka - 6 pieces', 'Paneer Tikka [6pcs]']) {
    const n = estimate({ name, priceInr: 209 })
    assert.equal(n.pieces, 6)
    assert.equal(n.grams, null)
    assert.equal(n.protein, plain.protein)
    assert.equal(n.value, null)
  }
  assert.equal(estimate({ name: 'Paneer Tikka Kuboos Shawarma (8")' }), null)
  assert.equal(estimate({ name: 'Paneer Tikka + Rice (6 pcs)' }), null)
})

test('rejects misleading partial matches, ranges and combos', () => {
  for (const name of ['Paneer Tikka Stuffed Garlic Bread','Butter Dal Fry (300 Gm)','Dal Makhani 200-300g','Paneer Tikka + Rice']) {
    assert.equal(estimate({ name }), null)
  }
})

test('compares equal weights, excludes sold out items and respects diet', () => {
  const meals = ['Dal Makhani 500g','Paneer Tikka 100g','Tandoori chicken','Unknown','Palak paneer'].map((name,i) =>
    ({ name, veg:i !== 2, available:i !== 4, nutrition:estimate({name}) }))
  const ranked = rank(meals,'protein')
  assert.equal(ranked[0], meals[2])
  assert.equal(comparisons(ranked,'protein')(meals[0]), meals[1])
  assert.equal(comparisons(ranked,'protein')(meals[3]), null)
  assert.equal(rank(meals,'energy')[0], meals[0])
})

test('pack labels never imply portion weight or protein per rupee', () => {
  const n = estimate({ name: 'Paneer Tikka (Pack of 2)', priceInr: 598 })
  assert.equal(n.code, 'ASC381')
  assert.equal(n.grams, null)
  assert.equal(n.value, null)
})
