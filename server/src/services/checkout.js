import { randomUUID } from 'node:crypto'
import { withFood } from '../mcp/food.js'
import { methodsFor, startPayment, checkPayment, publicPayment } from './upi.js'
import { resolveVariants, resolveExtras, extraGroups } from '../../../client/src/utils/options.js'

const reviews = new Map()
const busy = new Set()

export function rememberMeals(session, addressId, meals) {
  const choices = []
  for (const meal of meals) {
    if (meal.savedOnly || !meal.id || !meal.restaurantId || (meal.customizable && !meal.options) ||
        meal.available === false || !meal.priceInr) continue
    meal.selection = randomUUID()
    choices.push({ selection: meal.selection, options:meal.options, id: meal.id, restaurantId: meal.restaurantId,
      restaurant: meal.restaurant, price: meal.priceInr, addressId, expires: Date.now() + 900000 })
  }
  session.choices = [...(session.choices ?? []), ...choices].slice(-150)
}

function same(rows = [], expected = []) {
  if (!Array.isArray(rows) || rows.length !== expected.length) return false
  const keys = new Set(rows.map(r => JSON.stringify([String(r.group_id ?? r.groupId),
    String(r.variation_id ?? r.variationId ?? r.addon_id ?? r.addonId ?? r.id)])))
  return rows.every(r => r.quantity == null || r.quantity === 1) &&
    expected.every(c => keys.has(JSON.stringify([c.group,c.id])))
}

export function summarize(raw, choice, address, quantity) {
  const view = raw.data?.addressId ? raw.data : raw
  const cart = view.data ?? view
  const item = cart.items?.[0]
  const p = cart.pricing
  if (String(view.addressId) !== choice.addressId || !cart.cart_id ||
      String(cart.restaurant?.id) !== choice.restaurantId || cart.items?.length !== 1 ||
      String(item.menu_item_id) !== choice.id || item.quantity !== quantity ||
      item.in_stock === false || !same(item.addons,choice.addons) || !same(item.variants ?? item.variantsV2,choice.variants) ||
      cart.modifier_issue || view.modifier_issue || item.modifier_issue ||
      !p || ![p.item_total,p.delivery_charge,p.taxes_and_charges,p.to_pay].every(Number.isFinite) ||
      p.to_pay <= 0) return null
  const divisor = choice.divisor ?? [1,100].find(d => choice.price > 0 && Math.abs(p.item_total / d - choice.price * quantity) < 0.005)
  if (!divisor) return null
  choice.divisor = divisor
  const money = n => (n / divisor).toFixed(2)
  const methods = view.availablePaymentMethods ?? []
  const cash = methods.find(m => typeof m === 'string' && /^(cash|cod|cash on delivery)$/i.test(m))
  const groups = extraGroups(item.valid_addons ?? [], divisor, choice.options?.limits)
  const ready = (!choice.options?.extras || Array.isArray(item.valid_addons)) &&
    groups.every(g => {
      const count = (choice.addons ?? []).filter(c => c.group === g.id).length
      return count >= g.min && (!g.max || count <= g.max)
    })
  return { cartId: cart.cart_id, address, restaurant: cart.restaurant.name || choice.restaurant,
    groups, ready, upi:methodsFor(view), variants:choice.variants ?? [], addons:choice.addons ?? [],
    name: item.name, quantity, subtotal: money(p.item_total), delivery: money(p.delivery_charge),
    taxes: money(p.taxes_and_charges), total: money(p.to_pay), methods, cash }
}

export async function checkout(req, res, next, connect = withFood) {
  const { action, selection, quantity, token } = req.body ?? {}
  const key = req.sessionID
  const fail = message => res.status(409).json({ message })
  if (busy.has(key)) return fail('Another cart request is in progress.')
  const payment = req.session.payment
  if (action === 'payment' || payment?.state === 'pending' || payment?.state === 'uncertain') {
    if (!payment) return fail('No payment in this session. Check Swiggy Orders before paying again.')
    busy.add(key)
    try {
      if (action === 'payment' && payment.state === 'pending' && Date.now() >= payment.next) {
        await connect(req.session,call => checkPayment(payment,call),{timeout:9000})
      }
      return res.json({payment:publicPayment(payment)})
    } catch {
      if (payment.state === 'uncertain') return res.json({payment:publicPayment(payment)})
      return fail('Payment status unavailable. Check again before making another payment.')
    } finally { busy.delete(key) }
  }
  const review = reviews.get(key)
  const placing = action === 'confirm'
  const method = req.body?.method ?? 'cash'
  const upi = review?.summary.upi.find(m => m.key === method)
  const applying = action === 'extras'
  const choice = structuredClone(placing || applying ? review?.choice : req.session.choices?.find(c => c.selection === selection))
  if (!choice || !Number.isInteger(quantity) || quantity < 1 || quantity > 10 ||
      (placing || applying ? !token || token !== review.token || review.summary.quantity !== quantity ||
        (placing && (!(method === 'cash' ? review.summary.cash : upi) || !review.summary.ready)) ||
        review.expires < Date.now() : !['add','review'].includes(action) || choice.expires < Date.now())) {
    return fail('Open the meal again and review your cart.')
  }
  if (choice.options && !placing && !applying) {
    const result = resolveVariants(choice.options, req.body.variants ?? [], choice.price)
    if (!result) return fail('Select a valid option in each group.')
    choice.variants = result.selected
    choice.price = result.amount
    const last = req.session.lastCustomization
    if (action === 'review' && last?.selection === selection &&
        JSON.stringify(last.variants) === JSON.stringify(choice.variants)) {
      choice.addons = last.addons
      choice.divisor = last.divisor
    }
  }
  busy.add(key)
  reviews.delete(key)
  let mutation = false
  try {
    await connect(req.session, async call => {
      const { addressId, restaurantId, id } = choice
      const saved = (await call('get_addresses', {})).addresses.find(a => String(a.id) === addressId)
      if (!saved?.addressLine) return fail('Delivery address unavailable. Select an address again.')
      const read = () => call('get_food_cart', { addressId })
      let raw = await read()
      if (applying) {
        const current = summarize(raw,choice,saved.addressLine,quantity)
        if (JSON.stringify(current) !== JSON.stringify(review.summary)) return fail('Cart changed. Refresh the bill.')
        const extras = resolveExtras(current.groups,req.body.extras)
        if (!extras) return fail('Check the number of extras selected.')
        choice.addons = extras.selected
      }
      if (action === 'add') {
        const view = raw.data?.addressId ? raw.data : raw
        const cart = view.data ?? view
        if (cart.items?.length || cart.item_count > 0) return fail('Your Swiggy cart already contains items. Review the matching meal below or clear the cart in Swiggy first.')
        const empty = cart.item_count === 0 || (Array.isArray(cart.items) && !cart.items.length) ||
          /^(empty|empty_cart|cart_empty|cart is empty)$/i.test(cart.result)
        if (String(view.addressId) !== addressId || !empty) return fail('Swiggy did not confirm an empty cart for this address. Check your delivery address and cart in Swiggy, then retry.')
      }
      if (action === 'add' || applying) {
        mutation = true
        const row = { id, quantity }
        if (choice.variants?.length) row[choice.options.format] = choice.variants
        if (choice.addons) row.addons = choice.addons
        await call('update_food_cart', { restaurantId, addressId, cartItems: [row] })
        raw = await read()
      }
      const summary = summarize(raw, choice, saved.addressLine, quantity)
      if (!summary) return fail('The cart or price could not be verified. Check your cart in Swiggy before continuing.')
      if (summary.ready && !summary.upi.length && (!summary.methods.length || summary.methods.some(m => /upi/i.test(m)))) {
        const options = await call('get_payment_options',{addressId}).catch(() => ({}))
        const view = options.data ?? options
        if (!view.addressId || view.addressId === addressId) summary.upi = methodsFor(view)
      }
      if (placing) {
        if (JSON.stringify(summary) !== JSON.stringify(review.summary)) return fail('Your cart changed. Review the latest bill before ordering.')
        mutation = true
        const args = upi ? {paymentMethod:'UPI', ...(upi.kind === 'qr' ? {generateUPIQR:true} : {intentApp:upi.id})}
          : {paymentMethod:summary.cash}
        const result = await call('place_food_order', { addressId, ...args })
        const order = result.data ?? result
        if (upi && (order.status === 'PENDING_PAYMENT' || order.normalizedStatus === 'pending')) {
          req.session.payment = startPayment(order, summary, upi, addressId)
          return res.json({payment:publicPayment(req.session.payment)})
        }
        if (!order.orderId || order.status === 'PENDING_PAYMENT' ||
            !(order.normalizedStatus === 'success' || order.status === 'CONFIRMED')) {
          return fail('Order status uncertain. Check Swiggy Orders before trying again.')
        }
        return res.json({ orderId: order.orderId })
      }
      if (choice.options) req.session.lastCustomization = {
        selection:choice.selection, variants:choice.variants, addons:choice.addons, divisor:choice.divisor,
      }
      const ticket = { choice, summary, token: randomUUID(), expires: Date.now() + 120000 }
      reviews.set(key, ticket)
      setTimeout(() => { if (reviews.get(key) === ticket) reviews.delete(key) }, 120000).unref()
      res.json({ summary, token: ticket.token })
    }, { timeout: 7000 })
  } catch (error) {
    if (res.headersSent) return
    if (mutation) return fail('Update uncertain. Check your Swiggy cart and orders before trying again.')
    if (error.code === 401 || error.name === 'UnauthorizedError') return next(error)
    fail('Could not read your Swiggy cart. Please check Swiggy and retry.')
  } finally { busy.delete(key) }
}
