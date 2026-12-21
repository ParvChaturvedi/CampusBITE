import session from 'express-session'
import { connectDatabase } from './database.js'
import swiggy from './routes/swiggy.js'
import express from 'express'
import cors from 'cors'

const app = express()
const port = Number(process.env.PORT || 5000)
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

app.use(cors({ origin: clientOrigin }))
app.use(express.json())
try {
  const store = await connectDatabase()
  app.use('/api/swiggy', session({
    name: 'fit.sid', secret: process.env.SESSION_SECRET, store,
    resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 3600000 },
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

app.listen(port, '127.0.0.1', () => {
  console.log(`Swiggy Fit API: http://127.0.0.1:${port}/api/health`)
})

