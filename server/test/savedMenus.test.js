import test from 'node:test'
import assert from 'node:assert/strict'
import {readWithHistory, savedPage, savePage} from '../src/services/savedMenus.js'
import {rememberMeals} from '../src/services/checkout.js'

test('session survives restart and supports real dish searches during a gateway outage',async()=>{
  const session={}
  const args={addressId:'a',query:'Paneer',offset:0}
  await readWithHistory(session,'get_addresses',{},async()=>({addresses:[{id:'a',addressTag:'Home',private:'omit'}]}))
  await readWithHistory(session,'search_menu',args,async()=>({items:[
    {id:'1',restaurantId:'r',priceInr:200,name:'Paneer Tikka',selection:'old'},
    {id:'2',restaurantId:'r',priceInr:175,name:'Paneer roll'},
  ]}))
  const restored=JSON.parse(JSON.stringify(session))
  const limited=async()=>{throw Object.assign(new Error(),{code:429})}
  const locations=await readWithHistory(restored,'get_addresses',{},limited)
  assert.deepEqual(locations.addresses,[{id:'a',addressTag:'Home'}])
  const result=await readWithHistory(restored,'search_menu',{...args,query:'TIKKA'},limited)
  assert.equal(result.stale,true)
  assert.equal(result.items.length,1)
  rememberMeals(restored,'a',result.items)
  assert.equal(result.items[0].selection,undefined)
  assert.equal(savedPage(restored,{...args,addressId:'b'}),null)
  assert.equal(savedPage(restored,{...args,query:'Dal'}),null)
  assert.equal(savedPage(restored,{...args,query:''},Date.now(),true).items.length,2)
  await assert.rejects(readWithHistory(restored,'search_menu',args,async()=>{throw Object.assign(new Error(),{code:401})}),{code:401})
})
test('saved results expire and cannot extend themselves',()=>{
  const session={}
  const args={addressId:'a',query:'Dal',offset:0}
  savePage(session,args,{items:[{name:'Dal'}]},1)
  savePage(session,args,savedPage(session,args,100),100)
  assert.equal(savedPage(session,args,3600001),null)
})
