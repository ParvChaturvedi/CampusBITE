import test from 'node:test'
import assert from 'node:assert/strict'
import { checkPayment, startPayment, publicPayment, methodsFor } from '../src/services/upi.js'
import { checkout,rememberMeals } from '../src/services/checkout.js'

const order = {orderId:'01',paasId:'02',addressId:'a',cartId:'c',upiIntentUrl:'upi://pay?am=120.00',status:'PENDING_PAYMENT',pollingIntervalInMs:6000}
const qr = {kind:'qr',id:'scan'}
const paid = {paasId:'02',terminal:true,isTerminalSuccess:true}
test('UPI uses only offered methods, retains server context and respects the poll interval',async()=>{
  assert.deepEqual(methodsFor({platforms:{desktop:{methods:[qr]},mobile:{methods:[{id:'app',enabled:false}]}}}).map(m=>m.key),['qr:scan'])
  const p=startPayment(order,{total:'120.00',cartId:'c'},qr,'a')
  assert.equal(publicPayment(p).paasId,undefined)
  assert.equal(publicPayment(p).link,order.upiIntentUrl)
  await checkPayment(p,assert.fail)
  p.next=0
  await checkPayment(p,async(name,args)=>{
    assert.equal(name,'check_payment_status')
    assert.deepEqual(args,{orderId:'01',paasId:'02',addressId:'a',cartId:'c'})
    return {...paid,confirmed:true}
  })
  assert.equal(p.state,'confirmed')
  await checkPayment(p,assert.fail)
})
test('pending, refund, mismatched amount and explicit confirmation',async()=>{
  for (const [status,expected] of [[{terminal:false},'pending'],[{isTerminalFailure:true},'failed'],[{status:'REFUND_INITIATED'},'failed'],[{confirmed:false},'confirmed']]) {
    const p=startPayment(order,{total:'125',cartId:'c'},qr,'a')
    assert.equal(publicPayment(p).link,null)
    p.next=0
    let confirmations=0
    await checkPayment(p,async(name,args)=>{
      if(name==='check_payment_status') return {...paid,...status}
      assert.equal(name,'confirm_order')
      assert.equal(args.paasId,undefined)
      confirmations++
      return {orderId:'01',result:'success'}
    })
    assert.equal(p.state,expected)
    assert.equal(confirmations,expected==='confirmed'?1:0)
  }
})
test('checkout passes QR or app arguments exactly, blocks duplicate placement and rejects invented methods',async()=>{
  for (const method of ['qr:scan','intent:app','intent:unknown']) {
    const session={}
    const meal={id:'d',restaurantId:'r',priceInr:100}
    rememberMeals(session,'a',[meal])
    const calls=[]
    const connect=async(_,run)=>run(async(name,args)=>{
      if(name==='get_addresses') return {addresses:[{id:'a',addressLine:'test'}]}
      if(name==='get_food_cart') return {addressId:'a',availablePaymentMethods:['UPI'],data:{cart_id:'c',restaurant:{id:'r'},items:[{menu_item_id:'d',quantity:1}],pricing:{item_total:100,delivery_charge:15,taxes_and_charges:5,to_pay:120}}}
      if(name==='get_payment_options') return {platforms:{desktop:{methods:[qr]},mobile:{methods:[{id:'app'}]}}}
      if(name==='place_food_order'){calls.push(args);return order}
      assert.fail(name)
    })
    async function send(action,token){
      let response
      await checkout({session,sessionID:method,body:{action,method,quantity:1,selection:meal.selection,token}},{status(){return this},json(v){response=v}},assert.fail,connect)
      return response
    }
    const review=await send('review')
    const result=await send('confirm',review.token)
    if(method==='intent:unknown'){assert.equal(calls.length,0);continue}
    assert.equal(result.payment.state,'pending')
    await send('confirm',review.token)
    assert.deepEqual(calls,[{addressId:'a',paymentMethod:'UPI',...(method==='qr:scan'?{generateUPIQR:true}:{intentApp:'app'})}])
  }
})
