// The selectable racers. All are original characters. Choosing one only
// changes how the player's car looks: every racer uses the same sprite box,
// hitbox and handling, so scores stay comparable (and the server's score
// checks stay valid) whichever racer is picked.
//
// IDs are saved locally and synced to the account (Player.selectedCar), so
// never rename or reuse one once released. The server keeps a copy of the
// list in server/src/config/gameRules.js; server/test/gameRules.test.js
// fails if the two drift apart.

export const DEFAULT_RACER_ID = 'classic'

export const RACERS = Object.freeze([
  {
    id: 'classic',
    name: 'Nova',
    number: 7,
    role: 'The hotshot',
    tagline: 'Fastest kid on the circuit, and he knows it.',
    model: 'nova',
    colors: { body: '#2ec4ff', stripe: '#ffffff', accent: '#ffd23f' },
    // Traffic colours that would look too much like this racer.
    trafficAvoid: [],
  },
  {
    id: 'workhorse',
    name: 'Gus',
    number: 19,
    role: 'The workhorse',
    tagline: 'Never the fastest. Never quits.',
    model: 'gus',
    colors: { body: '#d9a521', stripe: '#ffffff', accent: '#1f3b73', patch: '#9c7a3c' },
    trafficAvoid: ['#ffd23f', '#ff8c1a'],
  },
  {
    id: 'coupe',
    name: 'Vega',
    number: 12,
    role: 'The strategist',
    tagline: 'Reads the road three moves ahead.',
    model: 'vega',
    colors: { body: '#7b2d6e', stripe: '#c9d1dc' },
    trafficAvoid: ['#b57bff'],
  },
  {
    id: 'veteran',
    name: 'Ironsides',
    number: 1,
    role: 'The champion',
    tagline: 'Won it all before you were built.',
    model: 'ironsides',
    colors: { body: '#2f6e3e', stripe: '#e8b923', accent: '#e8b923' },
    trafficAvoid: ['#3ddc84'],
  },
])

export const RACER_IDS = Object.freeze(RACERS.map((racer) => racer.id))

/** The racer with this ID, or the default racer for anything unknown. */
export function getRacer(id) {
  return RACERS.find((racer) => racer.id === id) ?? RACERS[0]
}

export function isRacerId(id) {
  return RACER_IDS.includes(id)
}
