import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog.jsx'

const render = (props) =>
  renderToStaticMarkup(
    <ConfirmDialog title="Leave the race?" message="You will be ranked last." confirmLabel="Leave" onConfirm={() => {}} onCancel={() => {}} {...props} />,
  )

describe('ConfirmDialog', () => {
  it('is a modal alert dialog named by its title and message', () => {
    const html = render()
    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('aria-modal="true"')
    const labelled = html.match(/aria-labelledby="([^"]+)"/)[1]
    const described = html.match(/aria-describedby="([^"]+)"/)[1]
    expect(html).toContain(`id="${labelled}"`)
    expect(html).toContain(`id="${described}"`)
    expect(html).toMatch(/<h2[^>]*>Leave the race\?<\/h2>/)
  })

  it('puts the safe choice first and styles a dangerous one in red', () => {
    const html = render({ cancelLabel: 'Keep racing', danger: true })
    expect(html.indexOf('Keep racing')).toBeLessThan(html.indexOf('>Leave<'))
    expect(html).toContain('menu-button-danger')
    expect(render()).not.toContain('menu-button-danger')
  })
})
