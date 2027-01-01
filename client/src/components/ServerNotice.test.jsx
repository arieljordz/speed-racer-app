import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ServerNotice } from './ServerNotice.jsx'

const render = (status) =>
  renderToStaticMarkup(<ServerNotice wake={{ subscribe: () => () => {}, getStatus: () => status, retry: () => {} }} />)

describe('ServerNotice', () => {
  it.each([
    ['slow', 'The server is waking up. After a quiet time this can take a minute.'],
    ['retrying', 'Cannot reach the server. Trying again…'],
    ['offline', 'You are offline. The app continues when you are connected.'],
  ])('explains the %s status, with no button', (status, text) => {
    const html = render(status)
    expect(html).toContain('role="status"')
    expect(html).toContain(text)
    expect(html).not.toContain('<button')
  })

  it('offers to try again after the last retry', () => {
    const html = render('failed')
    expect(html).toContain('The server could not be reached.')
    expect(html).toMatch(/<button[^>]*>Try again<\/button>/)
  })

  it('is an empty status region when there is nothing to tell', () => {
    expect(render(null)).toMatch(/^<div role="status"[^>]*><\/div>$/)
  })
})
