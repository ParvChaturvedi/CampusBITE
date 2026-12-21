import test from 'node:test'
import assert from 'node:assert/strict'
import { menuOptions, resolveVariants, resolveExtras } from '../../client/src/utils/options.js'
import { checkout, rememberMeals } from '../src/services/checkout.js'

const options = menuOptions({priceModel:'combination',hasAddons:true,variantsV2:[
  {groupId:'crust',name:'Crust',variations:[{id:'thin',name:'Thin',price:18500,dependsOn:{groupId:'size',variationId:'large'}}]},
  {groupId:'size',name:'Size',variations:[{id:'small',name:'Small'},{id:'large',name:'Large'}]},
]},100)

test('paired combination prices replace base, legacy prices add, unavailable choices are rejected',()=>{
  assert.equal(resolveVariants(options,['large','thin'],120).amount,185)
  assert.equal(resolveVariants(options,['small','thin'],120),null)
  const single = menuOptions({priceModel:'additive',variations:[
    {groupId:'portion',id:'full',name:'Full',price:25},
    {groupId:'portion',id:'half',name:'Half',price:0,inStock:0},
  ]},1)
  assert.equal(single.format,'variants')
  assert.equal(resolveVariants(single,['full'],90).amount,115)
  assert.equal(resolveVariants(single,['half'],90),null)
})

test('only cart-approved extras can be submitted and confirmation checks selected IDs',async()=>{
  const session = {}
  const meal = {id:'d',restaurantId:'r',priceInr:120,customizable:true,options}
  rememberMeals(session,'a',[meal])
  let cart = {items:[]}
  const writes = []
  let orders = 0
  const connect = async (_,run)=>run(async (name,args)=>{
    if(name==='get_addresses') return {addresses:[{id:'a',addressLine:'Test'}]}
    if(name==='get_food_cart') return {addressId:'a',availablePaymentMethods:['Cash'],data:cart}
    if(name==='update_food_cart'){
      const row = args.cartItems[0]
      writes.push(row)
      const total = row.addons?.length ? 20500 : 18500
      cart = {cart_id:'c',restaurant:{id:'r'},pricing:{item_total:total,to_pay:total+1000,taxes_and_charges:0,delivery_charge:1000},
        items:[{menu_item_id:'d',name:'Pizza',quantity:1,
          variants:row.variantsV2.map(c=>({group_id:c.group,variation_id:c.id})),
          addons:row.addons?.map(c=>({group_id:c.group,id:c.id})),
          valid_addons:[{group_id:'dip',name:'Dip',minAddons:1,maxAddons:1,choices:[
            {id:'red',name:'Red',price:2000},{id:'green',name:'Green',price:2000}]}]}]}
      return {}
    }
    if(name==='place_food_order'){orders++;return {status:'CONFIRMED',orderId:'ok'}}
  })
  const send = async (action,token,extras)=>{
    let response
    const body = {action,token,extras,quantity:1,selection:meal.selection,variants:['large','thin']}
    await checkout({session,sessionID:'custom',body},{status(){return this},json(data){response=data}},assert.fail,connect)
    return response
  }
  const first = await send('add')
  assert.equal(first.summary.ready,false)
  assert.equal(writes[0].variants,undefined)
  assert.equal(writes[0].variantsV2[1].id,'thin')
  assert.ok((await send('confirm',first.token)).message)
  for (const ids of [[],['fake'],['red','green'],['red','red']]) assert.equal(resolveExtras(first.summary.groups,[ids]),null)
  assert.equal(resolveExtras(first.summary.groups,[['red']]).amount,20)
  const updated = await send('extras',first.token,[['red']])
  assert.equal(updated.summary.total,'215.00')
  assert.equal(updated.summary.ready,true)
  assert.equal(writes[1].addons[0].id,'red')
  cart.items[0].addons[0].id = 'green'
  assert.ok((await send('confirm',updated.token)).message)
  assert.equal(orders,0)
  cart.items[0].addons[0].id = 'red'
  const refreshed = await send('review')
  assert.equal((await send('confirm',refreshed.token)).orderId,'ok')
  assert.equal(orders,1)
})
