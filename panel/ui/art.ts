// Static SVG only. Never put project text in here.
// Icons, logo and robots come from Pyramid Monitor (same owner, Apache-2.0).
import type { SeatName } from '../protocol.ts'

const paths: Record<string, string> = {
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  flag: '<path d="M5 21V4c5-4 10 4 15 0v11c-6 3-9-4-15 0"/>',
  fork: '<circle cx="6" cy="5" r="2.4"/><circle cx="6" cy="19" r="2.4"/><circle cx="18" cy="7" r="2.4"/><path d="M6 7.5v9M8.5 19a10.5 10.5 0 0 0 9.5-9.5"/>',
  pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6" stroke-width="2.3"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10 9-5M3 7l9 5v10M7.5 4.5l9 5"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
  rotate: '<path d="M20 7V3m0 4h-4M4 17v4m0-4h4M20 7a9 9 0 0 0-16 2m0 8a9 9 0 0 0 16-2"/>',
  file: '<path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm8 0v6h5M8 13h8m-8 4h6"/>',
  hollow: '<circle cx="12" cy="12" r="8" stroke-dasharray="3 3"/>',
  gate: '<path d="M12 2.5a17 17 0 0 0 8.5 3v6.4c0 4.6-4 7.4-8.5 9.6-4.5-2.2-8.5-5-8.5-9.6V5.5a17 17 0 0 0 8.5-3Z"/><path d="m8 12 3 3 5-6"/>',
  person: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.1"/>',
  conflict:
    '<path d="M10.4 4.1a1.85 1.85 0 0 1 3.2 0l8.3 14.2a1.8 1.8 0 0 1-1.6 2.7H3.7a1.8 1.8 0 0 1-1.6-2.7ZM12 9v4.5m0 3.5v.05"/>',
  work: '<path d="M14.5 6.5a4 4 0 0 0-5.3 5L3.5 17.2a2 2 0 0 0 3 3l5.8-5.7a4 4 0 0 0 5-5.3L14.8 11.7 12.3 9.2Z"/>',
  chat: '<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1.9-1.1 1.8m0 2.8v.1"/>',
  show: '<path d="M13 4h7v7m0-7-9 9M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  unknown: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/><path d="M8 12h8"/>',
  awaiting: '<circle cx="12" cy="12" r="9" stroke-dasharray="4 3.1"/><path d="M12 7.5V12l3 2"/>',
  // The only filled icon: accepted work.
  verified: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="m7.5 12.3 3 3 6-6.3" stroke="var(--base)" stroke-width="2.4"/>',
}
export const icon = (name: string) =>
  `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">${paths[name]}</svg>`
export const logo = `<svg aria-hidden="true" viewBox="0 0 30 30"><path d="M15 1 7.5 13.4 15 16.6 22.5 13.4Z" fill="#6df2de"/><path d="M15 1v15.6l7.5-3.2Z" fill="#3dbcd6"/><path d="M6.4 16 15 20l8.6-4 2.4 4.2L15 25 4 20.2Z" fill="#64baff"/><path d="M15 20v5l11-4.8-2.4-4.2Z" fill="#5381e6"/><path d="m3 22.7 12 5 12-5 1.8 3.2L15 30 1.2 25.9Z" fill="#9486ff"/></svg>`

const badges = {
  hub: '<circle cx="32" cy="17" r="2.6"/><path d="M29.6 15.8 24 13m10.4 2.8L40 13m-8 6.6V23"/>',
  layers: '<path d="m23 15 9-5 9 5-9 5zM23 19l9 5 9-5"/>',
  code: '<path d="m27 13-5 4 5 4m10-8 5 4-5 4m-3-10-4 12"/>',
  tick: '<path d="m24 17 5 5 10-10"/>',
  lens: '<circle cx="31" cy="15" r="4.6"/><path d="m34.5 18.5 4.5 4.5"/>',
  none: '',
}
const seats: Record<SeatName, keyof typeof badges> = {
  coordinator: 'hub', builder: 'code', architect: 'layers', verifier: 'tick',
  reproducer: 'lens', tracer: 'lens', behavior: 'tick', integration: 'tick',
}

/** The same seat always gets the same robot, in the proposal and in the team. */
export function portrait(seat: SeatName | null) {
  const badge = seat ? seats[seat] : 'none'
  return `<svg class="bot bot-${badge}" aria-hidden="true" viewBox="0 0 64 70">
  <ellipse cx="32" cy="64" rx="26" ry="4" fill="currentColor" opacity=".15"/>
  <path d="M12 63v-4c0-15 40-15 40 0v4q-20 5-40 0" fill="currentColor"/>
  <path d="M19 51 26 65h12l7-14" fill="#19345b"/><path d="M26 59h12" stroke="currentColor" stroke-width="2"/>
  <rect x="5" y="29" width="54" height="14" rx="5" fill="currentColor"/>
  <rect x="9" y="8" width="46" height="46" rx="18" fill="#b2c9e6"/>
  <rect x="9" y="7" width="46" height="42" rx="17" fill="#edf6ff"/>
  <path d="M10 29q1-23 22-23t22 23" fill="currentColor"/>
  <path d="M15 23Q21 9 32 9" stroke="#fff" stroke-width="3" fill="none" opacity=".6"/>
  <g fill="none" stroke="#122845" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${badges[badge]}</g>
  <rect x="14" y="26" width="36" height="20" rx="9" fill="#0c1e39"/>
  <path d="M17 33q2-5 10-5h13" fill="none" stroke="#4c6483" stroke-width="1.4"/>
  <path d="M25 34v5m14-5v5" stroke="currentColor" stroke-width="4.4" stroke-linecap="round"/>
  <circle cx="25" cy="34" r="1" fill="#fff"/><circle cx="39" cy="34" r="1" fill="#fff"/>
  </svg>`
}
