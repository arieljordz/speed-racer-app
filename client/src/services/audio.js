// Chiptune-style sound effects and music, synthesized with the Web Audio
// API. Nothing is loaded from files, so audio works offline and has no
// licensing concerns. Browsers only allow audio after a user gesture, so
// nothing plays until unlock() is called from a click or key press.

const MUSIC_BPM = 150
const STEPS_PER_BAR = 8 // eighth notes
const LOOKAHEAD = 0.15 // seconds of music scheduled ahead
const SCHEDULER_INTERVAL = 25 // ms

/** MIDI note number to frequency in Hz. */
export function midiToFrequency(note) {
  return 440 * 2 ** ((note - 69) / 12)
}

// Original four-bar loop: i - VI - VII - V in A minor.
// Each chord lists [bass root, arpeggio notes...] as MIDI numbers.
export const MUSIC_CHORDS = [
  { bass: 45, arp: [69, 72, 76] }, // A minor
  { bass: 41, arp: [65, 69, 72] }, // F major
  { bass: 43, arp: [67, 71, 74] }, // G major
  { bass: 40, arp: [64, 68, 71] }, // E major
]
const BASS_PATTERN = [0, 0, 12, 0, 0, 12, 0, 12] // semitone offsets per eighth
const ARP_PATTERN = [0, 1, 2, 1, 2, 1, 0, 1] // index into chord.arp per eighth
export const MUSIC_LOOP_STEPS = MUSIC_CHORDS.length * STEPS_PER_BAR

/** Notes to play at a step of the music loop. */
export function musicStep(step) {
  const chord = MUSIC_CHORDS[Math.floor(step / STEPS_PER_BAR) % MUSIC_CHORDS.length]
  const beat = step % STEPS_PER_BAR
  return {
    bass: chord.bass + BASS_PATTERN[beat],
    lead: chord.arp[ARP_PATTERN[beat]],
    hat: beat % 2 === 1,
  }
}

const SOUND_EFFECTS = {
  move: (a, t) => a.tone({ type: 'square', freq: 660, endFreq: 880, start: t, duration: 0.05, volume: 0.12 }),
  pass: (a, t) => {
    a.tone({ type: 'square', freq: 1320, start: t, duration: 0.04, volume: 0.08 })
    a.tone({ type: 'square', freq: 1760, start: t + 0.04, duration: 0.05, volume: 0.08 })
  },
  crash: (a, t) => {
    a.noise({ start: t, duration: 0.6, volume: 0.5, filterFrom: 2000, filterTo: 150 })
    a.tone({ type: 'square', freq: 140, endFreq: 40, start: t, duration: 0.4, volume: 0.25 })
  },
  // Multiplayer: two racers touching. A short thud, lighter than a crash.
  bump: (a, t) => {
    a.noise({ start: t, duration: 0.18, volume: 0.3, filterFrom: 900, filterTo: 200 })
    a.tone({ type: 'square', freq: 220, endFreq: 110, start: t, duration: 0.12, volume: 0.18 })
  },
  start: (a, t) => {
    ;[523, 659, 784, 1047].forEach((freq, i) =>
      a.tone({ type: 'square', freq, start: t + i * 0.07, duration: 0.08, volume: 0.12 }),
    )
  },
  gameOver: (a, t) => {
    ;[392, 330, 262].forEach((freq, i) =>
      a.tone({ type: 'triangle', freq, start: t + i * 0.16, duration: 0.18, volume: 0.3 }),
    )
  },
  newBest: (a, t) => {
    ;[784, 988, 1175, 1568].forEach((freq, i) =>
      a.tone({ type: 'square', freq, start: t + i * 0.09, duration: i === 3 ? 0.3 : 0.1, volume: 0.12 }),
    )
  },
  select: (a, t) => a.tone({ type: 'square', freq: 880, start: t, duration: 0.03, volume: 0.08 }),
  // Multiplayer: a race was found and needs accepting. Two rising chimes.
  matchFound: (a, t) => {
    ;[659, 988, 659, 988].forEach((freq, i) =>
      a.tone({ type: 'triangle', freq, start: t + i * 0.12, duration: 0.1, volume: 0.25 }),
    )
  },
}

export class AudioService {
  constructor() {
    this.ctx = null
    this.sfxEnabled = true
    this.musicEnabled = true
    this.musicTimer = null
    this.musicBus = null
    this.noiseBuffer = null
  }

  get isSupported() {
    return typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext)
  }

  /** Create or resume the audio context. Call from a user gesture. */
  unlock() {
    if (!this.isSupported) return
    if (!this.ctx) {
      const Context = window.AudioContext || window.webkitAudioContext
      this.ctx = new Context()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.6
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
  }

  get ready() {
    return this.ctx !== null && this.ctx.state !== 'closed'
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = enabled
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = enabled
    if (!enabled) this.stopMusic()
  }

  play(name) {
    if (!this.sfxEnabled || !this.ready) return
    SOUND_EFFECTS[name]?.(this, this.ctx.currentTime + 0.005)
  }

  tone({ type, freq, endFreq, start, duration, volume, destination = this.master }) {
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration)
    // Short attack and release avoid clicks.
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain).connect(destination)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  }

  noise({ start, duration, volume, filterFrom = 4000, filterTo = filterFrom, destination = this.master }) {
    if (!this.noiseBuffer) {
      const length = this.ctx.sampleRate
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate)
      const data = this.noiseBuffer.getChannelData(0)
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    }
    const source = this.ctx.createBufferSource()
    source.buffer = this.noiseBuffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(filterFrom, start)
    filter.frequency.exponentialRampToValueAtTime(filterTo, start + duration)
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    source.connect(filter).connect(gain).connect(destination)
    source.start(start)
    source.stop(start + duration)
  }

  startMusic() {
    if (!this.musicEnabled || !this.ready || this.musicTimer !== null) return
    // A fresh bus per session lets stopMusic() cut notes already scheduled.
    this.musicBus = this.ctx.createGain()
    this.musicBus.gain.value = 0.35
    this.musicBus.connect(this.master)
    this.musicStep = 0
    this.nextNoteTime = this.ctx.currentTime + 0.06
    this.musicTimer = setInterval(() => this.scheduleMusic(), SCHEDULER_INTERVAL)
    this.scheduleMusic()
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer)
      this.musicTimer = null
    }
    const bus = this.musicBus
    this.musicBus = null
    if (bus && this.ctx) {
      bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02)
      setTimeout(() => bus.disconnect(), 200)
    }
  }

  scheduleMusic() {
    const eighth = 60 / MUSIC_BPM / 2
    while (this.nextNoteTime < this.ctx.currentTime + LOOKAHEAD) {
      const { bass, lead, hat } = musicStep(this.musicStep)
      const t = this.nextNoteTime
      const bus = this.musicBus
      this.tone({ type: 'triangle', freq: midiToFrequency(bass), start: t, duration: eighth * 0.9, volume: 0.5, destination: bus })
      this.tone({ type: 'square', freq: midiToFrequency(lead), start: t, duration: eighth * 0.6, volume: 0.12, destination: bus })
      if (hat) this.noise({ start: t, duration: 0.03, volume: 0.12, filterFrom: 9000, destination: bus })
      this.nextNoteTime += eighth
      this.musicStep = (this.musicStep + 1) % MUSIC_LOOP_STEPS
    }
  }
}
