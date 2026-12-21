import test from 'node:test'
import assert from 'node:assert/strict'
import {food, closeFood} from '../src/mcp/food.js'

test('Discover addresses and searches share one MCP handshake within a session',async t=>{
  let starts=0
  t.mock.method(globalThis,'fetch', async (url,init)=>{
    if(init.method==='GET') return new Response(null,{status:405})
    const {method,id,params}=JSON.parse(init.body)
    if(method==='notifications/initialized') return new Response(null,{status:202})
    if(method==='initialize') starts++
    const result = method==='initialize' ?
      {protocolVersion:params.protocolVersion,serverInfo:{name:'test',version:'1'},capabilities:{tools:{}}} :
      {content:[],structuredContent:params.name==='get_addresses'?{addresses:[{id:'a'}]}:{items:[{name:'Dal'}]}}
    return Response.json({jsonrpc:'2.0',id,result})
  })
  const session={id:'test-read',tokens:{access_token:'fixture'}}
  try {
    assert.equal((await food(session,'get_addresses',{})).addresses.length,1)
    const result=await food(session,'search_menu',{query:'Dal',addressId:'a',offset:0})
    assert.equal(result.items[0].name,'Dal')
    assert.equal(starts,1)
    await food({...session,id:'second-read'},'get_addresses',{})
    assert.equal(starts,2)
  } finally {closeFood(session.id);closeFood('second-read')}
})
