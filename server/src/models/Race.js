import mongoose from 'mongoose'

// History of finished multiplayer races. Written once when a race ends;
// positions during the race live only in server memory.
const racerSchema = new mongoose.Schema(
  {
    playerId: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, required: true },
    racerId: { type: String, required: true },
    place: { type: Number, required: true },
    status: { type: String, enum: ['finished', 'dnf', 'left'], required: true },
    finishTime: { type: Number, default: null }, // seconds
    distance: { type: Number, required: true }, // meters
    crashes: { type: Number, default: 0 },
    carsPassed: { type: Number, default: 0 },
  },
  { _id: false },
)

const raceSchema = new mongoose.Schema(
  {
    raceId: { type: String, required: true, unique: true },
    roomCode: { type: String, required: true },
    isPublic: { type: Boolean, default: false },
    seed: { type: Number, required: true },
    raceDistance: { type: Number, required: true }, // meters
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    winner: { playerId: String, name: String },
    rankings: { type: [racerSchema], default: [] },
    status: { type: String, enum: ['finished', 'abandoned'], default: 'finished' },
  },
  { timestamps: true },
)

raceSchema.index({ 'rankings.userId': 1, createdAt: -1 })

export const Race = mongoose.models.Race ?? mongoose.model('Race', raceSchema)
