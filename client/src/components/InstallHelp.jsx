import { ShareIcon } from './icons.jsx'
import { MenuPanel } from './MenuPanel.jsx'

/** Install steps for iPhone and iPad, where a page cannot open the dialog. */
export function InstallHelp({ onBack }) {
  return (
    <MenuPanel title="Install" titleId="install-title" onBack={onBack} focusBack>
      <div className="flex flex-col gap-3">
        <p>Add Speed Racer to your Home Screen to play it full screen, like any other app.</p>
        <ol className="panel-card flex list-decimal flex-col gap-2 pl-8">
          <li>
            Tap <ShareIcon className="inline size-5 align-[-4px] text-sky" /> <strong>Share</strong> in your browser. It
            may be inside the <strong>•••</strong> menu.
          </li>
          <li>
            Choose <strong>Add to Home Screen</strong>. You may need to scroll down.
          </li>
          <li>
            Tap <strong>Add</strong>.
          </li>
        </ol>
        <p className="text-muted">Not in the list? Open this page in Safari and try again.</p>
      </div>
    </MenuPanel>
  )
}
