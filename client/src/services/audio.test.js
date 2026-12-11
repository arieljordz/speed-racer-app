import { describe, expect, it } from 'vitest'
import { AudioService, MUSIC_CHORDS, MUSIC_LOOP_STEPS, midiToFrequency, musicStep } from './audio.js'

describe('audio helpers', () => {
  it('converts MIDI notes to frequencies', () => {
    expect(midiToFrequency(69)).toBe(440)
    expect(midiToFrequency(81)).toBeCloseTo(880)
    expect(midiToFrequency(57)).toBeCloseTo(220)
  })

  it('plays the chord tones of the current bar', () => {
    for (let step = 0; step < MUSIC_LOOP_STEPS; step++) {
      const chord = MUSIC_CHORDS[Math.floor(step / 8)]
      const notes = musicStep(step)
      expect(chord.arp).toContain(notes.lead)
      expect([chord.bass, chord.bass + 12]).toContain(notes.bass)
    }
  })

  it('loops after four bars', () => {
    expect(MUSIC_LOOP_STEPS).toBe(32)
    expect(musicStep(0)).toEqual(musicStep(MUSIC_LOOP_STEPS))
  })
})

describe('AudioService without Web Audio', () => {
  it('does nothing and does not throw when audio is unavailable', () => {
    const audio = new AudioService()
    expect(audio.isSupported).toBe(false)
    expect(() => {
      audio.unlock()
      audio.play('crash')
      audio.startMusic()
      audio.stopMusic()
      audio.setMusicEnabled(false)
    }).not.toThrow()
  })
})
