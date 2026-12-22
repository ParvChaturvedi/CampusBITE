import test from 'node:test'
import assert from 'node:assert/strict'
import {challenges,weekRange,publicInvite} from '../src/routes/community.js'
import {isEmptyCartNotice} from '../src/mcp/food.js'

test('empty cart notices require a successful empty payload and explicit wording',()=>{
  const data={statusCode:0,statusMessage:'CART',successful:true,data:null}
  const message=[{type:'text',text:'Cart is empty'}]
  assert.equal(isEmptyCartNotice(data,message),true)
  assert.equal(isEmptyCartNotice(data,[]),false)
  assert.equal(isEmptyCartNotice({...data,data:{items:[{}]}},message),false)
  assert.equal(isEmptyCartNotice({...data,successful:false},message),false)
})
test('league Monday reset uses IST and repeated meals do not earn variety points',()=>{
  assert.equal(weekRange(new Date('2026-12-20T18:29Z')).start,'2026-12-14')
  assert.equal(weekRange(new Date('2026-12-20T18:30Z')).start,'2026-12-21')
  const diary=['Dal','dal ',' DAL','Idli','Dosa'].map((name,i)=>({day:String(i),name}))
  assert.equal(challenges(diary.slice(0,3))[1].progress,1)
  assert.deepEqual(challenges(diary).map(c=>c.progress),[1,3,5])
})
test('invitation hides identifiers and code from the guest',()=>{
  const row={host:'host',guest:'guest',status:'pending',code:'secret',_id:'id'}
  assert.equal(publicInvite(row,'stranger'),null)
  assert.equal(publicInvite(row,'guest').code,undefined)
  assert.equal(publicInvite(row,'guest').host,false)
})
