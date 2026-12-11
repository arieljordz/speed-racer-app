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
  }
}

export const Player = mongoose.models.Player ?? mongoose.model('Player', playerSchema)
