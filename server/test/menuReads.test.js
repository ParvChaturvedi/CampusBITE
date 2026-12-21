import test from 'node:test'
import assert from 'node:assert/strict'
import {menuRead,limited,retryAfter} from '../src/services/menuReads.js'

test('reuse lookup for same session and query only, coalesce simultaneous reads',async()=>{
  let calls=0
  const read=(id,addressId,offset=0)=>menuRead(id,'search_menu',{query:'Dal',addressId,offset},async()=>({items:[{name:'Dal',seq:++calls}]}))
  const [a,b]=await Promise.all([read('s','a'),read('s','a')])
  a.items[0].selection='private'
  assert.equal(b.items[0].selection,undefined)
  assert.equal((await read('s','a')).items[0].selection,undefined)
  await read('s','b')
  await read('s','a',10)
  await read('other','a')
  assert.equal(calls,4)
})

test('a menu limit respects Retry-After while keeping saved addresses available', async()=>{
  await menuRead('limited','get_addresses',{},async()=>({addresses:[{id:'1'}]}))
  limited('limited','120')
  assert.ok(retryAfter('limited')>110)
  assert.equal((await menuRead('limited','get_addresses',{},assert.fail)).addresses.length,1)
  await assert.rejects(menuRead('limited','search_menu',{addressId:'1',query:'Dal',offset:0},assert.fail),{code:429})
})
