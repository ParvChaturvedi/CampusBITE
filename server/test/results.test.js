import test from 'node:test'
import assert from 'node:assert/strict'
import { readFoodResult } from '../src/mcp/results.js'

for (const field of ['addresses', 'items']) {
  test(`reads direct and wrapped ${field}`, () => {
    const payload = { [field]: [{ id: '1' }] }
    for (const structuredContent of [payload, { success: true, data: payload }]) {
      assert.deepEqual(readFoodResult({ structuredContent }, field), payload)
    }
    assert.deepEqual(readFoodResult({ structuredContent: { [field]: [] } }, field), { [field]: [] })
  })
}

test('distinguishes failures from empty results', () => {
  assert.throws(() => readFoodResult({ isError: true }, 'addresses'), { code: 'TOOL_FAILED' })
  assert.throws(() => readFoodResult({ structuredContent: { success: false } }, 'items'), { code: 'TOOL_FAILED' })
  assert.throws(() => readFoodResult({ structuredContent: {} }, 'addresses'), { code: 'INVALID_RESULT' })
})
