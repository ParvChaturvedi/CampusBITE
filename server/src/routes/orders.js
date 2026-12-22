import { Router } from 'express'
import { food } from '../mcp/food.js'
import { retryAfter } from '../services/menuReads.js'
import { deliveryOptions } from '../services/home.js'
import { orderItems, orderList, tracking } from '../services/orders.js'

const router=Router()
router.use((req,res,next)=>{
  const wait=retryAfter(req.sessionID)
  if (wait) return next(Object.assign(new Error('Limited'),{code:429,retryAfter:wait}))
  next()
})
router.post('/',async(req,res)=>{
  const s=req.session
  const preferred=req.body?.addressId || s.selectedAddressId
  let addressId=s.addresses?.includes(preferred) ? preferred : null
  if (!addressId) {
    const delivery=deliveryOptions(await food(s,'get_addresses',{}),preferred)
    s.addresses=delivery.addresses.map(a=>a.id)
    addressId=delivery.addressId
    if (!addressId) return res.json({addresses:delivery.addresses})
  }
  const orders=orderList(await food(s,'get_food_orders',{addressId,orderCount:15}))
  s.orderIds=orders.map(o=>o.id)
  res.json({orders})
})

router.post('/:action',async(req,res)=>{
  const s=req.session
  const orderId=req.body?.orderId
  if (typeof orderId!=='string' || !orderId ||
      !(s.orderIds?.includes(orderId) || s.lastOrder===orderId ||
        (s.payment?.state==='confirmed' && String(s.payment.context?.orderId ?? '')===orderId)))
    return res.status(404).json({message:'Refresh Orders to find this order.'})
  if (req.params.action==='details')
    return res.json(orderItems(await food(s,'get_food_order_details',{orderId}),orderId))
  if (req.params.action!=='track') return res.sendStatus(404)
  const last=s.lastTracking
  if (last?.orderId===orderId && last.until>Date.now())
    return res.json({...last.data,seconds:last.data.seconds ? Math.ceil((last.until-Date.now())/1000):null})
  const data=await tracking((name,args)=>food(s,name,args),orderId,last?.orderId===orderId && last.data.manual)
  // Fallback tracking has no provider-defined polling interval, so require a user refresh.
  s.lastTracking={orderId,data,until:Date.now()+(data.seconds||5)*1000}
  res.json(data)
})
export default router
