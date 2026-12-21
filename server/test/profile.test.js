import test from 'node:test'
import assert from 'node:assert/strict'
import { validProfile } from '../src/models/profile.js'

test('validates goal, diet, budget, targets and exclusions before saving', () => {
  const input = { name: 'Alex', diet: 'egg', goal: 'weight', budget: 150, kcal: null, protein: 15, allergies: [], dislikes: ['peas'] }
  assert.ok(validProfile(input))
  for (const patch of [{ name: ' ' }, { diet: 'invalid' }, { goal: '' }, { budget: 301 }, { kcal: -1 }, { allergies: [null] }]) {
    assert.ok(!validProfile({ ...input, ...patch }))
  }
})
