import express from 'express'
import cors from 'cors'

const app = express()
const port = Number(process.env.PORT || 5000)
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

app.use(cors({ origin: clientOrigin }))
app.use(express.json())

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Swiggy Fit backend is running',
  })
})

app.listen(port, '127.0.0.1', () => {
  console.log(`Swiggy Fit API: http://127.0.0.1:${port}/api/health`)
})
