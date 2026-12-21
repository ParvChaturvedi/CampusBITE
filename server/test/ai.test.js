import test from 'node:test'
import assert from 'node:assert/strict'
import { validate } from '../src/ai/nutrition.js'

const answer = { choice: 0, confidence: 'high', ingredients: ['paneer'] }
test('rejects confident partial matches and invalid candidate choices', () => {
  const dish = { name: 'Paneer Tikka Kuboos Shawarma', options: ['Paneer shaslik/tikka'] }
  assert.equal(validate(answer, dish).reference, null)
  assert.equal(validate({ ...answer, choice: 25 }, dish).reference, null)
})
test('accepts a whole recipe only with high confidence', () => {
  const dish = { name: 'Special Dal Makhani', options: ['Dal makhani'] }
  assert.equal(validate(answer, dish).reference, 'Dal makhani')
  assert.equal(validate({ ...answer, confidence: 'uncertain' }, dish).reference, null)
})

test('unmatched composites use whole-dish profiles and reject invalid numbers', () => {
  const dish = { name: 'Paneer Tikka Stuffed Garlic Bread', options: ['Paneer shaslik/tikka'] }
  const row = { ...answer, identifiable: true, lighter: { protein: 8, carbs: 22, fat: 6 }, richer: { protein: 10, carbs: 25, fat: 14 } }
  const data = validate(row, dish)
  assert.equal(data.reference, null)
  assert.deepEqual(data.range.kcal, [174, 266])
  assert.deepEqual(data.range.protein, [8, 10])
  assert.equal(validate({ ...row, identifiable: false }, dish).range, null)
  for (const fat of [-1, 101, NaN, '10']) {
    assert.equal(validate({ ...row, lighter: { ...row.lighter, fat } }, dish).range, null)
  }
})

import { resolveBatch, failure } from '../src/ai/nutrition.js'

const batch = [0, 1].map(id => ({ id, name: 'Test dish', options: [] }))
const response = id => ({ id, ingredients: [], identifiable: false })
test('retry only duplicated or missing IDs, retaining valid results', async () => {
  const calls = []
  const { resolved } = await resolveBatch(batch, async input => {
    calls.push(input.map(dish => dish.id))
    return calls.length === 1 ? [response(0), response(1), response(1)] : [response(1)]
  })
  assert.deepEqual(calls, [[0, 1], [1]])
  assert.equal(resolved.size, 2)
})
test('partial success survives a failed retry', async () => {
  const { resolved, warning } = await resolveBatch(batch, async input => {
    if (input.length === 1) throw new Error('google-503')
    return [response(1)]
  })
  assert.deepEqual([...resolved.keys()], [1])
  assert.ok(warning)
})
test('quota failures never cause automatic repeat calls', async () => {
  let calls = 0
  await assert.rejects(resolveBatch(batch, async () => {
    calls++
    throw new Error('google-429')
  }), error => failure(error)[0] === 429)
  assert.equal(calls, 1)
})

test('retry invalid nutrition only and accept multilingual ingredients', async () => {
  const calls = []
  const profile = { protein: 5, carbs: 12, fat: 3 }
  const { resolved } = await resolveBatch(batch, async input => {
    calls.push(input.map(d => d.id))
    const dish = { id: 1, identifiable: true, ingredients: ['पनीर'], lighter: profile }
    return calls.length === 1 ? [response(0), dish] : [{ ...dish, richer: { ...profile, fat: 5 } }]
  })
  assert.deepEqual(calls, [[0, 1], [1]])
  assert.equal(resolved.get(0).reason, 'unclear')
  assert.deepEqual(resolved.get(1).range.fat, [3, 5])
})
