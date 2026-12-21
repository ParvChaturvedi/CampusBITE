import { Router } from 'express'
import mongoose from 'mongoose'
import { digest } from '../database.js'

export const Entry = mongoose.model('DiaryEntry', new mongoose.Schema({
  owner:String, day:String, name:String, grams:Number, source:String,
  kcal:Number, protein:Number, carbs:Number, fat:Number, requestId:String,
},{timestamps:true}))
Entry.schema.index({owner:1,day:1})
const diary = Router()
const fields = 'name grams kcal protein carbs fat source day'
const dayValid = day => typeof day==='string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day)
diary.use((req,res,next)=>{
  if (!req.session.profileCode) return res.status(409).json({message:'Restore your profile first.'})
  res.locals.owner=digest(req.session.profileCode)
  next()
})

export function entryData(body) {
  if (!body || !dayValid(body.day) || typeof body.name!=='string' || !body.name.trim() ||
    body.name.length>180 || !Number.isFinite(body.grams) || body.grams<=0 || body.grams>10000 ||
    !['Manual','Menu nutrition','Recipe estimate'].includes(body.source)) return null
  const {day,name,grams,source}=body
  const data={day,name:name.trim(),grams,source}
  for (const key of ['kcal','protein','carbs','fat']) {
    const value=body[key]
    if (value===null) {data[key]=null;continue}
    if (!Number.isFinite(value) || value<0 || value>100000) return null
    data[key]=value
  }
  return data
}

diary.get('/',async(req,res)=>{
  if (!dayValid(req.query.day)) return res.status(400).json({message:'Choose a valid date.'})
  res.json(await Entry.find({owner:res.locals.owner,day:req.query.day}).select(fields).sort({createdAt:-1}).lean())
})
diary.post('/',async(req,res)=>{
  const data=entryData(req.body)
  if (!data || typeof req.body.requestId!=='string' || !/^[a-f0-9-]{36}$/.test(req.body.requestId))
    return res.status(400).json({message:'Check your meal name, portion and nutrition values.'})
  const owner=res.locals.owner
  const _id=digest(owner+req.body.requestId).slice(0,24)
  await Entry.updateOne({_id,owner},{$setOnInsert:{...data,owner}},{upsert:true})
  res.json({saved:true})
})
diary.post('/remove',async(req,res)=>{
  if (!mongoose.isObjectIdOrHexString(req.body?.id)) return res.status(400).json({message:'Invalid meal.'})
  await Entry.deleteOne({_id:req.body.id,owner:res.locals.owner})
  res.json({removed:true})
})
diary.use((err,req,res,next)=>res.status(503).json({message:'Diary unavailable. Please retry.'}))
export default diary
