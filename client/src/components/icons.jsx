// Hand-drawn inline SVG icons (no icon library). Each draws in
// currentColor on a 24x24 grid with chunky rounded strokes to match the
// cartoon art. Icons are decorative: the button around them carries the
// accessible name, so they are always aria-hidden.

function Icon({ children, className = '', filled = false }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export const PlayIcon = (p) => (
  <Icon {...p} filled>
    <path d="M8 5.5v13l10.5-6.5z" />
  </Icon>
)

export const PauseIcon = (p) => (
  <Icon {...p} filled>
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </Icon>
)

export const BackIcon = (p) => (
  <Icon {...p}>
    <path d="M19 12H6M11.5 6 5.5 12l6 6" />
  </Icon>
)

export const CloseIcon = (p) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
)

export const RestartIcon = (p) => (
  <Icon {...p}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
    <path d="M4.5 4.5v4h4" />
  </Icon>
)

export const HomeIcon = (p) => (
  <Icon {...p}>
    <path d="M4 11 12 4l8 7" />
    <path d="M6.5 9.5V20h11V9.5" />
    <path d="M10 20v-5h4v5" />
  </Icon>
)

export const GearIcon = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
    <circle cx="12" cy="12" r="6.6" />
  </Icon>
)

export const TrophyIcon = (p) => (
  <Icon {...p}>
    <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5" />
    <path d="M12 14v3M8 20h8M9.5 17h5" />
  </Icon>
)

export const CarIcon = (p) => (
  <Icon {...p}>
    <rect x="7" y="2.5" width="10" height="19" rx="4" />
    <path d="M9 8h6M9 15.5h6" />
    <path d="M5 6.5v3M19 6.5v3M5 14.5v3M19 14.5v3" />
  </Icon>
)

export const HelpIcon = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6v.4" />
    <circle cx="12" cy="17" r=".4" fill="currentColor" />
  </Icon>
)

export const UserIcon = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20.5a8 8 0 0 1 16 0" />
  </Icon>
)

export const UsersIcon = (p) => (
  <Icon {...p}>
    <circle cx="9" cy="8.5" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M15.5 5.2a3.5 3.5 0 0 1 0 6.6M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
  </Icon>
)

export const FlagIcon = (p) => (
  <Icon {...p}>
    <path d="M5 21V4" />
    <path d="M5 4h13l-2.5 4.5L18 13H5" />
  </Icon>
)

export const SoundIcon = ({ off = false, ...p }) => (
  <Icon {...p}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    {off ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />}
  </Icon>
)

export const MusicIcon = ({ off = false, ...p }) => (
  <Icon {...p}>
    <path d="M9 18V5.5l11-2V16" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="17.5" cy="16" r="2.5" />
    {off && <path d="M3 3l18 18" />}
  </Icon>
)

export const ArrowLeftIcon = (p) => (
  <Icon {...p} filled>
    <path d="M16 4.5v15L5 12z" />
  </Icon>
)

export const ArrowRightIcon = (p) => (
  <Icon {...p} filled>
    <path d="M8 4.5v15L19 12z" />
  </Icon>
)

export const ChevronUpIcon = (p) => (
  <Icon {...p}>
    <path d="M5 15l7-7 7 7" />
  </Icon>
)

export const ChevronDownIcon = (p) => (
  <Icon {...p}>
    <path d="M5 9l7 7 7-7" />
  </Icon>
)

export const ChevronLeftIcon = (p) => (
  <Icon {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
)

export const ChevronRightIcon = (p) => (
  <Icon {...p}>
    <path d="M9 5l7 7-7 7" />
  </Icon>
)

export const InstallIcon = (p) => (
  <Icon {...p}>
    <path d="M12 4v10.5M7 10l5 5 5-5" />
    <path d="M4.5 16v4h15v-4" />
  </Icon>
)

export const ShareIcon = (p) => (
  <Icon {...p}>
    <path d="M12 15V3.5M8 7l4-4 4 4" />
    <path d="M8 10.5H5.5V21h13V10.5H16" />
  </Icon>
)
