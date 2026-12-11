import mongoose from 'mongoose'

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true },
    // Lower-case copy so "Ace" and "ace" cannot both be registered.
    usernameLower: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Never returned by default queries.
    passwordHash: { type: String, required: true, select: false },
    avatar: { type: String, default: '' },
  },
  { timestamps: true },
)

userSchema.pre('validate', function setUsernameLower() {
  if (this.username) this.usernameLower = this.username.toLowerCase()
})

/** Public view of a user: never includes the email or password hash. */
userSchema.methods.toPublic = function toPublic() {
  return { id: String(this._id), username: this.username, avatar: this.avatar, createdAt: this.createdAt }
}

export const User = mongoose.models.User ?? mongoose.model('User', userSchema)
