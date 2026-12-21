import mongoose from 'mongoose'
import { MongoStore, createWebCryptoAdapter } from 'connect-mongo'
import { createHash } from 'node:crypto'

const { Schema } = mongoose
export const Profile = mongoose.model('Profile', new Schema({
  _id: String, name: String, goal: String, diet: String, budget: Number,
  allergies: [String], dislikes: [String], kcal: Number, protein: Number,
}, { timestamps: true }))
export const Cache = mongoose.model('NutritionCache', new Schema({
  _id: String, result: Schema.Types.Mixed, expiresAt: { type: Date, expires: 0 },
}, { collection: 'nutritionCache' }))

export const digest = value => createHash('sha256').update(value).digest('hex')
export async function readProfile(code) {
  if (!code) return null
  return Profile.findById(digest(code)).select('-_id -__v -createdAt -updatedAt').lean()
}

export async function connectDatabase() {
  const { MONGODB_URI, SESSION_SECRET, SESSION_ENCRYPTION_KEY } = process.env
  if (!MONGODB_URI || !SESSION_SECRET || !SESSION_ENCRYPTION_KEY) throw new Error('Missing database configuration')
  await mongoose.connect(MONGODB_URI, { dbName: 'campusbite', serverSelectionTimeoutMS: 8000 })
  await Promise.all([Profile.init(), Cache.init()])
  await mongoose.connection.db.collection('sessions').createIndex({ expires: 1 }, { expireAfterSeconds: 0 })
  return MongoStore.create({
    autoRemove: 'disabled',
    client: mongoose.connection.getClient(),
    dbName: 'campusbite',
    cryptoAdapter: createWebCryptoAdapter({ secret: SESSION_ENCRYPTION_KEY }),
    collectionName: 'sessions',
  })
}
