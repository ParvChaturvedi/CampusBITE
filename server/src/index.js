import session from 'express-session'
import { connectDatabase } from './database.js'
import swiggy from './routes/swiggy.js'
import express from 'express'
import mongoose from 'mongoose'
import { access } from 'node:fs/promises'
import cors from 'cors'
import { fileURLToPath } from 'node:url'
import { production,clientOrigin,proxyHops } from './config.js'

const app = express()
const port = Number(process.env.PORT || 5000)
if (production && proxyHops) app.set('trust proxy',proxyHops)
app.disable('x-powered-by')

app.use(cors({ origin: clientOrigin }))
app.use(express.json())
try {
  const store = await connectDatabase()
  app.use('/api/swiggy', session({
    name: 'fit.sid', secret: process.env.SESSION_SECRET, store,
    resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, secure:production, sameSite: 'lax', maxAge: 3600000 },
  }), swiggy)
} catch (error) {
  console.error('Atlas startup failed', error.name, error.code)
  process.exit(1)
}
app.use((error, req, res, next) => {
  console.warn('Request failed', error.name, error.code)
  res.status(503).json({ message: 'Service unavailable. Please retry.' })
})

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Swiggy Fit backend is running',
  })
})

app.get('/api/ready', async (req,res)=>{
  res.set('Cache-Control','no-store')
  try {
    if(mongoose.connection.readyState!==1) throw new Error('Disconnected')
    await mongoose.connection.db.command({ping:1},{timeoutMS:2500})
    res.json({ready:true})
  } catch { res.status(503).json({ready:false}) }
})

if (production) {
  const root=fileURLToPath(new URL('../../client/dist/',import.meta.url))
  await access(root+'index.html')
  app.use((req,res,next)=>{
    res.set('X-Content-Type-Options','nosniff')
    res.set('Referrer-Policy','same-origin')
    next()
  })
  app.use('/api',(req,res)=>res.status(404).json({message:'Unknown endpoint'}))
  app.use(express.static(root))
  app.get('/{*path}',(req,res)=>res.sendFile('index.html',{root}))
}
const server=app.listen(port, production?'0.0.0.0':'127.0.0.1', () => {
  console.log('Swiggy Fit listening on port',port)
})
function shutdown() {
  server.close(async()=>{
    await mongoose.disconnect()
    process.exit(0)
  })
  setTimeout(()=>process.exit(1),30000).unref()
}
process.once('SIGTERM',shutdown)
process.once('SIGINT',shutdown)
