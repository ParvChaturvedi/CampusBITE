import { estimate } from '../../../client/src/utils/nutrition.js'
import { restaurantNutrition } from '../../../client/src/utils/restaurantNutrition.js'

const text = v => typeof v === 'string' ? v.trim() : ''
const id = v => Number.isSafeInteger(v) ? String(v) : text(v)
const delivered = value => /^(?:order[ _-])?delivered$/i.test(text(value))
const cancelled = value => /^(?:order[ _-])?cancelled$|^canceled$/i.test(text(value))
const unpack = raw => raw.data ?? raw

export function orderList(raw) {
  const {orders}=unpack(raw)
  if (!Array.isArray(orders)) throw new Error('Invalid history')
  return orders.filter(o=>id(o.orderId)).map(o=>{
    const status=text(o.orderStatus)
    const done=delivered(status) || delivered(o.orderDeliveryStatus)
    const stopped=cancelled(status) || cancelled(o.orderDeliveryStatus)
    return {id:id(o.orderId),restaurant:text(o.restaurantName),status,items:text(o.orderedItems),
      total:text(o.orderTotal),time:text(o.orderedTime),active:o.isActiveOrder===true && !done && !stopped,
      delivered:done && !stopped}
  }).sort((a,b)=>Number(b.active)-Number(a.active))
}

export function orderItems(raw,orderId) {
  const payload=unpack(raw)
  const o=payload.order ?? payload.data?.order ?? payload
  if (!o || id(o.order_id)!==orderId || !Array.isArray(o.order_items)) throw new Error('Invalid order')
  return {restaurant:text(o.restaurant_name),status:text(o.order_status),time:text(o.order_time),
    items:o.order_items.filter(i=>text(i.name)).map(i=>{
      const meal={name:text(i.name),restaurant:text(o.restaurant_name)}
      return {...meal,quantity:id(i.quantity),nutrition:restaurantNutrition(meal) ?? estimate(meal)}
    })}
}

export async function tracking(call,orderId,manual=false) {
  if (!manual) {
    const s=unpack(await call('get_food_delivery_status',{orderId}))
    if ((!s.disabled || s.orderId!=null) && id(s.orderId)!==orderId) throw new Error('Wrong delivery')
    if (!s.disabled) {
      const terminal=s.cancelled===true || s.delivered===true
      return {status:s.cancelled?'Cancelled':s.delivered?'Delivered':text(s.statusText)||'In progress',
        eta:terminal?'':text(s.etaText),deliveryBy:!terminal && Number.isFinite(s.deliveryBy)?s.deliveryBy:null,
        seconds:!terminal && Number.isFinite(s.pollIntervalSec) && s.pollIntervalSec>0 ? Math.max(15,s.pollIntervalSec):null,
        delivered:s.delivered===true && !s.cancelled,terminal}
    }
  }
  const raw=await call('track_food_order',{orderId})
  const payload=unpack(raw)
  const rows=payload.orders ?? payload.data?.orders
  const row=rows?.find(r=>id(r.orderId)===orderId)
  if (!row) return {status:'No active tracking update. Refresh your orders.',manual:true}
  const terminal=delivered(row.orderStatus)||cancelled(row.orderStatus)
  return {status:text(row.title)||text(row.orderStatus),subtitle:text(row.subtitle),
    eta:terminal?'':text(row.etaText),delivered:delivered(row.orderStatus),terminal,manual:true}
}
