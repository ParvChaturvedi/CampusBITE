import test from 'node:test'
import assert from 'node:assert/strict'
import { allowed, personalize, suggestionFor } from '../src/utils/profile.js'

const p = { goal: 'muscle', diet: 'veg', budget: 180, allergies: ['Peanuts'], dislikes: ['mushrooms'] }
const meal = { name: 'Dal', priceInr: 180, veg: true, available: true }
test('budget, availability, diet and exclusions apply together', () => {
  assert.ok(allowed(meal, p))
  for (const patch of [{ priceInr: 181 }, { priceInr: null }, { available: false }, { veg: null },
    { veg: false }, { name: 'Mushroom toast' }, { ingredients: ['groundnuts'] }]) {
    assert.equal(allowed({ ...meal, ...patch }, p), false)
  }
  assert.ok(allowed({ ...meal, name: 'Veggie bowl' }, { ...p, allergies: ['Eggs'] }))
  assert.equal(suggestionFor({ ...p, allergies: ['Milk'] }), 'Chana masala')
})

test('egg preference admits eggs but rejects named meat combinations', () => {
  const egg = { ...p, diet: 'egg' }
  assert.ok(allowed({ ...meal, veg: false, name: 'Egg bhurji' }, egg))
  assert.equal(allowed({ ...meal, veg: false, name: 'Chicken egg roll' }, egg), false)
})

const meals = [
  { ...meal, name: 'A', nutrition: { protein: 25, kcal: 500, fat: 20, carbs: 55, grams: 300, value: 16 } },
  { ...meal, name: 'B', nutrition: { protein: 5, kcal: 120, fat: 1, carbs: 22, grams: 200, value: 3 } },
  { ...meal, name: 'C', nutrition: { protein: 18, kcal: 216, fat: 8, carbs: 18, grams: 200, value: 10 } },
]
test('three goals have different winners for the same menu', () => {
  for (const [goal, first] of [['muscle','A'], ['weight','B'], ['balanced','C']]) {
    assert.equal(personalize(meals, { ...p, goal })[0].name, first)
  }
})
test('targets use fixed portions only, and AI ranges never claim target matches', () => {
  const targets = { ...p, kcal: 300, protein: 15 }
  assert.equal(personalize(meals, targets)[0].name, 'C')
  for (const patch of [{ customizable: true }, { nutrition: { ...meals[2].nutrition, grams: null } }, { nutrition: null, range: {} }]) {
    assert.doesNotMatch(personalize([{ ...meals[2], ...patch }], targets)[0].reason, /Meets/)
  }
})
