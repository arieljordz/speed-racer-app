import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MatchFoundDialog } from './MatchFoundDialog.jsx'

const NOW = 1_000_000

const render = (matchFound) =>
  renderToStaticMarkup(
    <MatchFoundDialog
      matchFound={{ deadline: NOW + 9500, acceptMs: 15_000, accepted: 1, needed: 4, youAccepted: false, ...matchFound }}
      serverNow={() => NOW}
      onAccept={() => {}}
      onDecline={() => {}}
    />,
  )

describe('MatchFoundDialog', () => {
  it('is a modal alert dialog with Accept and Decline', () => {
    const html = render()
    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('aria-modal="true"')
    expect(html).toMatch(/<h2[^>]*>Race found!<\/h2>/)
    expect(html).toContain('>Accept<')
    expect(html).toContain('>Decline<')
  })

  it('shows the time left and how many have accepted, not who', () => {
    const html = render()
    expect(html).toContain('10s left')
    expect(html).toContain('width:63.33')
    expect(html.match(/<li /g)).toHaveLength(4)
    expect(html.match(/data-accepted/g)).toHaveLength(1)
    expect(html).toContain('1 of 4 accepted')
  })

  it('waits for the others once you accept, keeping Decline', () => {
    const html = render({ youAccepted: true, accepted: 2 })
    expect(html).toContain('Waiting for others…')
    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain('>Decline<')
    expect(html.match(/data-accepted/g)).toHaveLength(2)
  })
})
