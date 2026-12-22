import test from 'node:test'
import assert from 'node:assert/strict'
import { checkout, rememberMeals, summarize, matchesAddress } from '../src/services/checkout.js'
import { normalizeMeals } from '../src/models/meal.js'

test('short cart ID and free default portion are verified without accepting arbitrary IDs or paid changes',()=>{
  const choice={addressId:'123456789__IN_branch',restaurantId:'r',id:'42',price:99,options:{groups:[]}}
  const variant={variation_id:3,group_id:4,name:'Half [300 Ml]',price:0}
  const raw={addressId:'123456789',data:{cart_id:'c',restaurant:{id:'r'},
    items:[{menu_item_id:42,quantity:1,variants:[variant],addons:[],valid_addons:[]}],
    pricing:{item_total:99,delivery_charge:51,taxes_and_charges:25.48,to_pay:175}}}
  const bill=summarize(raw,choice,'Campus',1)
  assert.equal(bill.total,'175.00')
  assert.equal(bill.variants[0].name,'Half [300 Ml]')
  assert.equal(matchesAddress(choice.addressId,'12345678'),false)
  assert.equal(summarize({...raw,addressId:'987654321'},choice,'Campus',1),null)
  assert.equal(summarize(raw,{...choice,variants:[{group:'4',id:'7'}]},'Campus',1),null)
  variant.price=10
  assert.equal(summarize(raw,choice,'Campus',1),null)
})

test('add-on groups are checked in the cart, missing required variants still block selection', () => {
  const row = { name:'Bread', restaurant_id:'r', menu_item_id:'d', price:100, hasAddons:true }
  const meals = normalizeMeals([
    { ...row, addons:[{minAddons:0}] },
    { ...row, addons:[{minAddons:0},{minAddons:1}] },
    { ...row, addons:[{}] }, row,
    { ...row, addons:[{minAddons:0}], hasVariants:true },
  ], [{type:'text',text:'Bread ₹100'}])
  rememberMeals({},'a',meals)
  assert.deepEqual(meals.map(m => Boolean(m.selection)),[true,true,true,true,false])
})

test('checkout guards the existing cart, changed totals and duplicate confirmation', async () => {
  const session = {}
  const meal = { id:'d', restaurantId:'r', priceInr:100 }
  rememberMeals(session,'a',[meal])
  const cart = { cart_id:'cart', restaurant:{id:'r',name:'Kitchen'},
    items:[{menu_item_id:'d',quantity:1,name:'Dal'}],
    pricing:{item_total:10000,delivery_charge:2000,taxes_and_charges:500,to_pay:12500} }
  let orders = 0, writes = 0, empty = false
  const connect = async (_,run) => run(async name => {
    if (name === 'get_addresses') return {addresses:[{id:'a',addressLine:'Test address'}]}
    if (name === 'get_food_cart') return {addressId:'a',availablePaymentMethods:['Cash'],data:empty ? {items:[]} : cart}
    if (name === 'update_food_cart') { empty = false; writes++; return {} }
    if (name === 'place_food_order') { orders++; return {status:'CONFIRMED',orderId:'123'} }
  })
  async function send(action, token) {
    const body = {action,token,selection:meal.selection,quantity:1}
    let response
    await checkout({session,sessionID:'test',body},{status(){return this},json(data){response=data}},assert.fail,connect)
    return response
  }
  assert.match((await send('add')).message,/already contains items/)
  assert.equal(writes,0)
  empty = true
  const first = await send('add')
  assert.equal(writes,1)
  assert.equal(first.summary.total,'125.00')
  cart.pricing.to_pay = 13500
  assert.match((await send('confirm',first.token)).message,/changed/)
  assert.equal(orders,0)
  const second = await send('review')
  assert.equal((await send('confirm',second.token)).orderId,'123')
  await send('confirm',second.token)
  assert.equal(orders,1)
})
