import { Router } from 'express'
import orders from './orders.js'
import { clientOrigin } from '../config.js'
import diary from './diary.js'
import community from './community.js'
import { Profile, digest, readProfile } from '../database.js'
import { randomBytes } from 'node:crypto'
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js'
import { begin, finish, food, withFood, closeFood } from '../mcp/food.js'
import { analyze, failure, cachedNutrition } from '../ai/nutrition.js'
import { deliveryOptions, loadHome, homeFailure, homeFeed, recommendations } from '../services/home.js'
import { savedPage } from '../services/savedMenus.js'
import { validProfile } from '../models/profile.js'
import { retryAfter } from '../services/menuReads.js'

const router = Router()
import { checkout, rememberMeals } from '../services/checkout.js'
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  res.set('Referrer-Policy', 'no-referrer')
  if (req.method === 'POST' && req.headers.origin !== clientOrigin) return res.sendStatus(403)
  next()
})
router.get('/status', async (req, res) => res.json({
  connected: Boolean(req.session.tokens),
  pendingPayment: ['pending','uncertain'].includes(req.session.payment?.state),
  profile: req.session.tokens ? await readProfile(req.session.profileCode) : null,
}))

router.post('/connect', async (req, res) => {
  if (req.session.tokens) return res.redirect(303, '/home')
  const url = await begin(req.session)
  delete req.session.redirect
  res.redirect(303, url)
})

router.get('/callback', async (req, res) => {
  const s = req.session
  const { code, state } = req.query
  if (!s.state || state !== s.state || Date.now() - s.started > 600000) return res.redirect('/?auth=failed')
  delete s.state
  let destination = '/?auth=failed'
  try {
    if (typeof code !== 'string') throw new Error('Consent cancelled')
    await finish(s, code)
    destination = '/home'
  } catch {
    delete s.tokens
  } finally {
    delete s.verifier
    delete s.redirect
    delete s.started
  }
  res.redirect(destination)
})

router.post('/disconnect', (req, res) => {
  closeFood(req.sessionID)
  req.session.destroy(() => res.clearCookie('fit.sid').redirect(303, '/'))
})

router.use((req, res, next) => {
  if (!req.session.tokens) return res.status(401).json({ message: 'Please reconnect Swiggy.' })
  next()
})

router.use('/diary',diary)
router.use('/orders',orders)
router.use('/community',community)
router.post('/checkout', checkout)

router.post('/profile', async (req, res) => {
  if (!validProfile(req.body)) return res.status(400).json({ message: 'Check your preferences and targets.' })
  const { name, goal, diet, budget, allergies, dislikes, kcal, protein } = req.body
  const profile = { name: name.trim(), goal, diet, budget, allergies, dislikes, kcal, protein }
  const code = req.session.profileCode ?? randomBytes(24).toString('hex')
  await Profile.updateOne({ _id: digest(code) }, { $set: profile }, { upsert: true })
  req.session.profileCode = code
  res.json(profile)
})

router.post('/profile/code', (req, res) => {
  if (!req.session.profileCode) return res.status(404).json({ message: 'Save a profile first.' })
  res.json({ code: req.session.profileCode })
})

router.post('/profile/restore', async (req, res) => {
  const code = req.body?.code
  const profile = typeof code === 'string' && /^[a-f0-9]{48}$/.test(code) && await readProfile(code)
  if (!profile) return res.status(404).json({ message: 'Check your recovery code.' })
  req.session.profileCode = code
  res.json(profile)
})

router.get('/addresses', async (req, res) => {
  const saved = req.session.delivery
  let delivery
  try {
    if (saved && Date.now()-saved.at < 300000) delivery = saved
    else delivery = deliveryOptions(await food(req.session, 'get_addresses', {}), req.session.selectedAddressId)
  } catch (error) {
    if (error.code !== 429 || !saved || Date.now()-saved.at > 600000) throw error
    delivery = saved
  }
  const { addresses } = delivery
  const addressId = req.session.selectedAddressId ?? delivery.addressId
  if (delivery !== saved) req.session.delivery = {...delivery,at:Date.now()}
  req.session.addresses = addresses.map(a => a.id)
  res.json(addresses.map(a => ({ ...a, selected: a.id === addressId })))
})

router.post('/home', async (req, res) => {
  const profile = await readProfile(req.session.profileCode).catch(error => {
    throw Object.assign(error,{homeFailure:homeFailure(error,'profile')})
  })
  if (!validProfile(profile)) return res.status(409).json({ message: 'Save or restore your fitness profile first.' })
  const preferred = req.body?.addressId ?? req.session.selectedAddressId
  const useCache = req.body?.useCache === true
  const key = digest(JSON.stringify([req.session.profileCode,profile,useCache]))
  const result = await homeFeed(req.sessionID,key,preferred,req.body?.refresh === true,() =>
    loadHome(run => withFood(req.session,run,{timeout:7500},{id:req.sessionID,force:req.body?.refresh===true}),
      preferred,profile,useCache ? cachedNutrition : null))
  if (result.addressId && req.body?.addressId === result.addressId) req.session.selectedAddressId = result.addressId
  if (result.addresses.length) {
    req.session.addresses = result.addresses.map(a => a.id)
    if (!result.cached && !result.limited) req.session.delivery = {addresses:result.addresses,addressId:result.addressId,at:Date.now()}
  }
  if (retryAfter(req.sessionID)) result.retryAfter = retryAfter(req.sessionID)
  if (result.retryAfter && !result.meals.length && !result.snacks.length) {
    const delivery = req.session.savedAddresses
    const addressId = result.addressId ?? (delivery && deliveryOptions(delivery,preferred).addressId)
    const saved = addressId && savedPage(req.session,{addressId,query:'',offset:0},Date.now(),true)
    if (saved) {
      const picks = await recommendations(profile,async()=>saved,useCache ? cachedNutrition : null)
      if (picks.meals.length) {
        Object.assign(result,picks,{addressId,refreshedAt:saved.asOf,menuError:null})
        if (!result.addresses.length && delivery) result.addresses = deliveryOptions(delivery,addressId).addresses
      }
    }
  }
  if (result.retryAfter) {
    for (const item of [...result.meals,...result.snacks]) item.savedOnly = true
  }
  rememberMeals(req.session, result.addressId, [...result.meals, ...result.snacks])
  res.json({ profile, ...result })
})

router.get('/saved-menus', (req,res) => {
  const delivery = req.session.savedAddresses
  if (!delivery || Date.now()-delivery.at >= 3600000) return res.json([])
  const {addresses, addressId} = deliveryOptions(delivery, req.session.selectedAddressId)
  const menus = addresses.flatMap(a => {
    const page = savedPage(req.session,{addressId:a.id,query:'',offset:0},Date.now(),true)
    return page ? [{...a,selected:a.id===addressId,count:page.items.length}] : []
  })
  res.json(menus)
})

router.post('/saved-menus', (req,res) => {
  const {addressId,query} = req.body ?? {}
  const delivery = req.session.savedAddresses
  if (typeof query !== 'string' || query.length>100 || !delivery || Date.now()-delivery.at >= 3600000 ||
      !delivery.addresses.some(a=>String(a.id)===addressId)) {
    return res.status(400).json({message:'Choose an address with recent menus.'})
  }
  const page = savedPage(req.session,{addressId,query:query.trim(),offset:0},Date.now(),!query.trim())
  if (!page) return res.json({items:[],stale:true,nextOffset:null})
  req.session.dishes = [...new Set([...(req.session.dishes ?? []),...page.items.map(item=>item.name)])].slice(-500)
  res.json(page)
})

router.post('/search', async (req, res) => {
  const { query, addressId, offset = 0 } = req.body ?? {}
  if (!Number.isSafeInteger(offset) || offset < 0 || typeof query !== 'string' || !query.trim() || query.length > 100 ||
      !req.session.addresses?.includes(addressId)) {
    return res.status(400).json({ message: 'Select a saved address and enter a dish.' })
  }
  const page = await food(req.session, 'search_menu', { query: query.trim(), addressId, offset })
  req.session.selectedAddressId = addressId
  rememberMeals(req.session, addressId, page.items)
  const previous = offset ? req.session.dishes ?? [] : []
  req.session.dishes = [...new Set([...previous, ...page.items.map(item => item.name)])].slice(-500)
  res.json(page)
})

router.post('/nutrition', async (req, res) => {
  const names = req.body?.names
  if (!Array.isArray(names) || !names.length || names.length > 20 ||
      names.some(name => typeof name !== 'string' || !req.session.dishes?.includes(name))) {
    return res.status(400).json({ message: 'Please search again before matching dishes.' })
  }
  try {
    res.json(await analyze(names))
  } catch (error) {
    const [status, message] = failure(error)
    console.warn('Nutrition request failed', status, message)
    res.status(status).json({ message })
  }
})

router.use((error, req, res, next) => {
  console.warn('Swiggy request failed', error.name, error.code)
  if (req.path === '/connect') return res.redirect(303, '/?auth=failed')
  if (error.code === 429) {
    const seconds=error.retryAfter || 60
    return res.status(429).set('Retry-After',String(seconds)).json({
      message:'Swiggy is limiting requests. Try again in ' + seconds + ' seconds.',retryAfter:seconds,limitedAt:error.limitedAt,
    })
  }
  if (error.homeFailure) return res.status(error.homeFailure.status).json({message:error.homeFailure.message})
  if (error instanceof UnauthorizedError || error.code === 401 || error.name === 'InvalidGrantError') {
    return req.session.destroy(() => res.status(401).json({ message: 'Reconnect Swiggy to continue.' }))
  }
  const action = req.path.startsWith('/orders') ? 'load Swiggy orders' : req.path === '/addresses' ? 'load your saved addresses' : 'search menus'
  const reason = error.code === 'INVALID_RESULT' ? 'Unexpected response format'
    : error.code === 'TOOL_FAILED' ? 'Tool request rejected' : 'Connection failed'
  res.status(502).json({ message: `${reason} while trying to ${action}. Please retry.` })
})
export default router

