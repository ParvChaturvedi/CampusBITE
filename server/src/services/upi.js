export function methodsFor(view) {
  const options = view.paymentOptions ?? view
  const rows = [
    ...(options.platforms?.desktop?.methods ?? []).map(m => ({...m,kind:'qr'})),
    ...(options.platforms?.mobile?.methods ?? []).map(m => ({...m,kind:'intent'})),
    ...(options.upiMethods ?? []),
    ...(options.allMethods ?? []).filter(m => m.groupName === 'UPI' || m.kind === 'qr'),
  ]
  const methods = new Map()
  for (const m of rows) {
    if (!m.id || m.enabled === false || !['qr','intent'].includes(m.kind)) continue
    const key = m.kind + ':' + m.id
    methods.set(key,{key,id:m.id,kind:m.kind,label:m.kind === 'qr' ? 'Scan UPI QR' : m.displayName || m.id})
  }
  return [...methods.values()].sort((a,b)=>a.key.localeCompare(b.key))
}

export function startPayment(order, summary, method, addressId) {
  if (!order.orderId || !order.paasId || order.addressId !== addressId ||
      (order.cartId && order.cartId !== summary.cartId)) throw new Error('Invalid payment context')
  const {orderId,cartId,lat,lng,paasId} = order
  const context = {orderId,addressId}
  if (cartId) context.cartId = cartId
  if (Number.isFinite(lat) && Number.isFinite(lng)) Object.assign(context,{lat,lng})
  const interval = Math.max(2000, Number(order.pollingIntervalInMs) || 5000)
  const until = Date.now() + (Number(order.maxTimeToPollForInMs) || 180000)
  let link = null
  try {
    const url = new URL(order.upiIntentUrl)
    const amount = url.searchParams.get('am')
    if (/^(upi|tez|phonepe|paytmmp|gpay):$/.test(url.protocol) &&
        (!amount || Number(amount) === Number(summary.total))) link = order.upiIntentUrl
    if (method.kind === 'intent' && !link && !amount) {
      const bridge = new URL(order.bridgeUrl)
      if (bridge.protocol === 'https:' && /(^|\.)swiggy\.com$/.test(bridge.hostname)) link = bridge.href
    }
  } catch { /* Status checks remain available without a usable link. */ }
  return {context,paasId,interval,until,next:Date.now()+interval,link,kind:method.kind,total:summary.total,state:'pending'}
}

export function publicPayment(p) {
  return {state:p.state,orderId:p.context.orderId,total:p.total,kind:p.kind,
    link:p.state === 'pending' && Date.now()<p.until ? p.link : null,
    delay:Math.max(0,p.next-Date.now()), remaining:Math.max(0,p.until-Date.now())}
}

export async function checkPayment(p,call) {
  if (p.state !== 'pending' || Date.now()<p.next) return
  p.next = Date.now()+p.interval
  const result = await call('check_payment_status',{...p.context,paasId:p.paasId})
  const s = result.data ?? result
  if (s.paasId !== p.paasId || (s.orderId && s.orderId !== p.context.orderId)) throw new Error('Payment mismatch')
  if (s.terminal !== true) return
  p.state = 'uncertain'
  if (s.isTerminalFailure === true || /refund/i.test(s.status)) { p.state='failed'; return }
  if (s.isTerminalSuccess !== true) return
  if (s.confirmed === true) { p.state='confirmed'; return }
  const response = await call('confirm_order',p.context)
  const confirmation = response.data ?? response
  if (confirmation.orderId === p.context.orderId && confirmation.result === 'success') p.state='confirmed'
}
