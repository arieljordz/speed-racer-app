import { describe, expect, it, vi } from 'vitest'
import { createInstallPrompt, INSTALL_METHOD } from './installPrompt.js'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15'

function fakeWindow({ userAgent = 'Chrome', maxTouchPoints = 0, standalone = false } = {}) {
  const win = new EventTarget()
  win.navigator = { userAgent, maxTouchPoints }
  win.matchMedia = () => ({ matches: standalone })
  return win
}

function offerInstall(win, prompt = vi.fn(async () => {})) {
  const event = new Event('beforeinstallprompt', { cancelable: true })
  event.prompt = prompt
  win.dispatchEvent(event)
  return event
}

describe('createInstallPrompt', () => {
  it('offers nothing until the browser says the game can be installed', () => {
    const win = fakeWindow()
    const install = createInstallPrompt(win)
    const listener = vi.fn()
    install.subscribe(listener)
    expect(install.getMethod()).toBeNull()

    const event = offerInstall(win)
    expect(event.defaultPrevented).toBe(true)
    expect(install.getMethod()).toBe(INSTALL_METHOD.prompt)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('opens the dialog once per event, and can be offered again', async () => {
    const win = fakeWindow()
    const install = createInstallPrompt(win)
    const event = offerInstall(win)
    await install.install()
    await install.install()
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(install.getMethod()).toBeNull()

    offerInstall(win)
    expect(install.getMethod()).toBe(INSTALL_METHOD.prompt)
  })

  it('survives a browser that refuses to open the dialog', async () => {
    const win = fakeWindow()
    const install = createInstallPrompt(win)
    offerInstall(win, vi.fn().mockRejectedValue(new Error('NotAllowedError')))
    await expect(install.install()).resolves.toBeUndefined()
  })

  it('stops offering once installed', () => {
    const win = fakeWindow()
    const install = createInstallPrompt(win)
    offerInstall(win)
    win.dispatchEvent(new Event('appinstalled'))
    expect(install.getMethod()).toBeNull()
  })

  it.each([
    ['iPhone', { userAgent: IPHONE }, INSTALL_METHOD.iosShare],
    ['iPad posing as a Mac', { userAgent: MAC, maxTouchPoints: 5 }, INSTALL_METHOD.iosShare],
    ['Mac', { userAgent: MAC }, null],
    ['iPhone, already installed', { userAgent: IPHONE, standalone: true }, null],
  ])('%s', (_name, options, expected) => {
    expect(createInstallPrompt(fakeWindow(options)).getMethod()).toBe(expected)
  })
})
