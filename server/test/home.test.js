import test from 'node:test'
import assert from 'node:assert/strict'
import { deliveryOptions, recommendations, loadHome, homeFeed } from '../src/services/home.js'

test('Home shares requests, isolates cached picks and enforces cooldown across refreshes', async () => {
  let time = 0, calls = 0
  const request = (key='profile',address='a') => homeFeed('session',key,address,true,async()=>{
    calls++
    if (calls === 2) throw Object.assign(new Error(),{homeFailure:{status:429}})
    return {addressId:address,refreshedAt:1,meals:[{name:'Dal'}],snacks:[]}
  },()=>time)
  const [first,second] = await Promise.all([request(),request()])
  first.meals[0].selection = 'token'
  assert.equal(second.meals[0].selection,undefined)
  assert.equal(calls,1)
  time = 11000
  const blocked = await request()
  assert.equal(blocked.retryAfter,60)
  assert.equal(blocked.meals[0].name,'Dal')
  time += 15000
  assert.equal((await request()).retryAfter,45)
  assert.deepEqual((await request('profile','b')).meals,[])
  assert.deepEqual((await request('different')).meals,[])
  assert.equal(calls,2)
  time += 45000
  await request()
  assert.equal(calls,3)
})

test('rate limit stops remaining searches and keeps successful dishes', async () => {
  let calls = 0
  const result = await recommendations(profile,async()=>{
    if (++calls === 1) return {items:[dish('Dal')]}
    throw Object.assign(new Error(),{code:429})
  })
  assert.equal(calls,2)
  assert.equal(result.limited,true)
  assert.equal(result.meals.length,1)
})
import { readFoodResult } from '../src/mcp/results.js'

const profile = { goal: 'muscle', diet: 'veg', budget: 200, allergies: [], dislikes: [] }

test('reconnects once for transient errors and preserves delivery options during outages', async () => {
  let connections = 0
  const connect = async run => {
    connections++
    return run(async name => {
      if (name === 'get_addresses') return {addresses:[{id:1,addressTag:'Home'}]}
      if (connections === 1) throw Object.assign(new Error(),{code:'ECONNRESET'})
      if (connections > 2) throw Object.assign(new Error(),{code:429})
      return {items:[dish('Dal')]}
    })
  }
  const result = await loadHome(connect,null,profile,async ()=>{ throw new Error() })
  assert.equal(result.meals.length,1)
  assert.equal(result.cacheUnavailable,true)
  const outage = await loadHome(connect,null,profile)
  assert.equal(outage.addressId,'1')
  assert.match(outage.menuError,/limiting requests/)
  assert.equal(connections,3)
})
const dish = (name, changes) => ({
  name, restaurantId: '1', priceInr: 150, veg: true, available: true, ...changes,
})

test('auto-selects only a sole address or a still valid choice', () => {
  const home = { id: 10, addressTag: 'Home' }
  const many = { addresses: [home, { id: 20, addressTag: 'Office' }] }
  assert.equal(deliveryOptions(many).addressId, null)
  assert.equal(deliveryOptions(many, '20').addressId, '20')
  assert.equal(deliveryOptions({ addresses: [home] }).addressId, '10')
  assert.equal(deliveryOptions({ addresses: [home] }, '20').addressId, null)
  const page = readFoodResult({ structuredContent: { data: { addresses: [home], total: 2 } } }, 'addresses')
  assert.equal(deliveryOptions(page).addressId, null)
  assert.equal(deliveryOptions({ addresses: [] }).addressId, null)
})

test('same menu, different saved goals change both search terms and order', async () => {
  const calls = []
  const search = async query => {
    calls.push(query)
    return { items: [dish('Paneer tikka'), dish('Paneer paratha')] }
  }
  const muscle = await recommendations(profile, search)
  assert.equal(muscle.meals[0].name, 'Paneer paratha')
  assert.equal(muscle.meals.length, 2)
  assert.equal(muscle.snacks.length, 0)
  assert.deepEqual(calls.splice(0), ['Paneer tikka', 'Chana masala', 'Sprouts chaat'])
  const weight = await recommendations({ ...profile, goal: 'weight' }, search)
  assert.equal(weight.meals[0].name, 'Paneer tikka')
  assert.deepEqual(calls, ['Salad', 'Soup', 'Fruit bowl'])
})

test('keeps only valid menu items, filters cached ingredients, and separates snacks', async () => {
  const calls = []
  const search = async term => {
    calls.push(term)
    return { items: [
      dish('Chicken curry', { veg: false }), dish('Paneer tikka'), dish('Mushroom toast'),
      dish('Curry', { priceInr: null }), dish('Rice', { priceInr: 151 }),
      dish('Idli', { available: false }), dish('Mystery bowl'),
      dish(term === 'Sprouts chaat' ? 'Fruit' : 'Dal'),
    ] }
  }
  const result = await recommendations({ ...profile, allergies: ['Milk', 'Peanuts'], dislikes: ['Mushroom'], budget: 150 },
    search, async () => new Map([['Mystery bowl', { ingredients: ['peanut'] }]]))
  assert.deepEqual(calls, ['Chana masala', 'Dal', 'Sprouts chaat'])
  assert.deepEqual(result.meals.map(m => m.name), ['Dal'])
  assert.deepEqual(result.snacks.map(m => m.name), ['Fruit'])
  assert.equal(result.partial, false)
})

test('partial failures keep valid results, outages and auth failures propagate', async () => {
  const fail = async () => { throw new Error('unavailable') }
  const partial = await recommendations(profile, async term => term === 'Paneer tikka' ? { items: [dish(term)] } : fail())
  assert.equal(partial.partial, true)
  assert.equal(partial.meals.length, 1)
  await assert.rejects(recommendations(profile, fail), /unavailable/)
  await assert.rejects(recommendations(profile, async term => {
    if (term === 'Paneer tikka') throw Object.assign(new Error('expired'), { code: 401 })
    return { items: [] }
  }), /expired/)
})
