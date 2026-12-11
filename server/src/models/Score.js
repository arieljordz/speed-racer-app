import mongoose from 'mongoose'
import { GAME_MODES } from '../config/gameRules.js'

const scoreSchema = new mongoose.Schema({
  // Optional so guest scores can be supported later; the API currently
  // requires an account to post.
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  username: { type: String, required: true },
  score: { type: Number, required: true, min: 0 },
  distance: { type: Number, required: true, min: 0 },
  carsPassed: { type: Number, required: true, min: 0 },
  gameMode: { type: String, enum: GAME_MODES, default: 'classic' },
  duration: { type: Number, required: true, min: 0 }, // seconds of play
  createdAt: { type: Date, default: Date.now },
})

// Leaderboard queries: best scores per mode, earliest first on ties.
scoreSchema.index({ gameMode: 1, score: -1, createdAt: 1 })

export const Score = mongoose.models.Score ?? mongoose.model('Score', scoreSchema)
