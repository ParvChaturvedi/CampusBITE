import { Router } from 'express'
import { randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import { digest } from '../database.js'
import { Entry } from './diary.js'

const invites = new mongoose.Schema({
  code:{type:String,unique:true}, host:String, guest:String, restaurant:String,
  spot:String, status:String, expires:{type:Date,expires:0},
})
invites.index({host:1,expires:1})
invites.index({guest:1,expires:1})
const Invite = mongoose.model('TogetherInvite',invites)
const Member = mongoose.model('LeagueMember',new mongoose.Schema({
  _id:String, campus:{type:String,index:true}, nickname:String,
}))
const router = Router()
router.use((req,res,next)=>{
  if (!req.session.profileCode) return res.status(409).json({message:'Restore your profile first.'})
  res.locals.owner=digest(req.session.profileCode)
  next()
})
const clean = (value,max) => typeof value==='string' && value.trim().length<=max ? value.trim() : ''
const active = () => ({expires:{$gt:new Date()}})
const invalid = (res,message) => res.status(400).json({message})

export function publicInvite(row,owner) {
  const host = row.host===owner
  if (!host && row.guest!==owner) return null
  return {id:String(row._id),restaurant:row.restaurant,spot:row.spot,expires:row.expires,
    status:row.status,host,code:host && row.status==='open' ? row.code : undefined}
}

router.get('/together',async(req,res)=>{
  const {owner}=res.locals
  const rows=await Invite.find({...active(),$or:[{host:owner},{guest:owner}]}).sort({_id:-1}).lean()
  res.json(rows.map(row=>publicInvite(row,owner)))
})
router.post('/together',async(req,res)=>{
  const {owner}=res.locals
  const {action,id}=req.body ?? {}
  let row
  if (action==='create') {
    const restaurant=clean(req.body.restaurant,100)
    const spot=clean(req.body.spot,60)
    if (!restaurant || !spot) return invalid(res,'Enter a restaurant and a public meeting spot.')
    if (await Invite.exists({...active(),host:owner,status:{$in:['open','pending']}}))
      return invalid(res,'Close your existing invitation first.')
    row=await Invite.create({restaurant,spot,host:owner,status:'open',code:randomBytes(6).toString('hex').toUpperCase(),
      expires:new Date(Date.now()+30*60000)})
  } else if (action==='join') {
    const code=clean(req.body.code,12).toUpperCase()
    if (!/^[A-F0-9]{12}$/.test(code)) return invalid(res,'Enter the 12-character invitation code.')
    row=await Invite.findOneAndUpdate({...active(),code,status:'open',host:{$ne:owner}},
      {$set:{guest:owner,status:'pending'}},{returnDocument:'after'})
  } else if (['accept','decline','cancel'].includes(action) && mongoose.isObjectIdOrHexString(id)) {
    const rule=action==='cancel' ? {$or:[{host:owner},{guest:owner}],status:{$ne:'closed'}} : {host:owner,status:'pending'}
    row=await Invite.findOneAndUpdate({_id:id,...active(),...rule},
      {$set:{status:action==='accept'?'confirmed':'closed'}},{returnDocument:'after'})
  }
  if (!row) return invalid(res,'This invitation is unavailable, expired or already used.')
  res.json(publicInvite(row,owner))
})

export function weekRange(now=new Date()) {
  const date = new Date(now.getTime()+19800000)
  const today=date.toISOString().slice(0,10)
  date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7)
  return {start:date.toISOString().slice(0,10),today}
}
export function challenges(entries) {
  const days=new Set(entries.map(e=>e.day)).size
  const dishes=new Set(entries.map(e=>e.name.toLowerCase().trim().replace(/\s+/g,' '))).size
  return [
    {title:'Log your first meal',progress:Math.min(days,1),goal:1,points:10},
    {title:'Try three different dishes',progress:Math.min(dishes,3),goal:3,points:20},
    {title:'Log meals on five days',progress:Math.min(days,5),goal:5,points:30},
  ]
}
router.post('/league',async(req,res)=>{
  const {owner}=res.locals
  if (req.body?.action==='leave') {
    await Member.deleteOne({_id:owner})
  } else {
    const campus=clean(req.body?.campus,24).toUpperCase()
    const nickname=clean(req.body?.nickname,24)
    if (req.body?.action!=='join' || !/^[A-Z0-9-]{4,24}$/.test(campus) || !nickname)
      return invalid(res,'Use a nickname and a campus code with 4–24 letters, numbers or hyphens.')
    await Member.updateOne({_id:owner},{$set:{campus,nickname}},{upsert:true})
  }
  res.json({ok:true})
})
router.get('/league',async(req,res)=>{
  const {owner}=res.locals
  const {start,today}=weekRange()
  const self=await Member.findById(owner).lean()
  const members=self ? await Member.find({campus:self.campus}).lean() : []
  const byOwner=new Map([[owner,[]]])
  for(const member of members) byOwner.set(member._id,[])
  const entries=await Entry.find({owner:{$in:[...byOwner.keys()]},day:{$gte:start,$lte:today}}).select('day name owner').lean()
  for(const entry of entries) byOwner.get(entry.owner).push(entry)
  const board=members.map(m=>{
    const points=challenges(byOwner.get(m._id)).reduce((sum,c)=>sum+(c.progress===c.goal?c.points:0),0)
    return {nickname:m.nickname,points,me:m._id===owner}
  }).sort((a,b)=>b.points-a.points || a.nickname.localeCompare(b.nickname))
  res.json({start,today,campus:self?.campus,board,challenges:challenges(byOwner.get(owner))})
})
router.use((err,req,res,next)=>res.status(503).json({message:'Community features are unavailable. Please retry.'}))
export default router
