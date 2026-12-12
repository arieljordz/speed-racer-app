import mongoose from 'mongoose'

// Per-user game progress. selectedCar is a racer ID (config/gameRules.js
// RACER_IDS, validated by the API); unlockedCars is ready for unlocks.
const playerSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    selectedCar: { type: String, default: 'classic' },
    unlockedCars: { type: [String], default: () => ['classic'] },
    totalGames: { type: Number, default: 0, min: 0 },
    totalDistance: { type: Number, default: 0, min: 0 },
    bestScore: { type: Number, default: 0, min: 0, index: true },
    // Multiplayer results, updated by the server when a race ends.
    multiplayer: {
      races: { type: Number, default: 0, min: 0 },
      wins: { type: Number, default: 0, min: 0 },
      podiums: { type: Number, default: 0, min: 0 },
      bestTime: { type: Number, default: null }, // seconds, finished races only
    },
  },
  { timestamps: true },
)

playerSchema.methods.toPublic = function toPublic() {
  return {
    selectedCar: this.selectedCar,
    unlockedCars: this.unlockedCars,
    totalGames: this.totalGames,
    totalDistance: this.totalDistance,
    bestScore: this.bestScore,
    multiplayer: {
      races: this.multiplayer?.races ?? 0,
      wins: this.multiplayer?.wins ?? 0,
      podiums: this.multiplayer?.podiums ?? 0,
      bestTime: this.multiplayer?.bestTime ?? null,
    },
  }
}

export const Player = mongoose.models.Player ?? mongoose.model('Player', playerSchema)
