// Everything in a board is untrusted. Values become text unless this file or
// art.ts made them, so a template is the only way to put data on the page.
import { icon } from './art.ts'

export class Markup {
  readonly value: string
  constructor(value: string) {
    this.value = value
  }
}

function escape(value: unknown): string {
  if (value instanceof Markup) return value.value
  if (Array.isArray(value)) return value.map(escape).join('')
  if (value == null || value === false) return ''
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export const html = (parts: TemplateStringsArray, ...values: unknown[]) =>
  new Markup(parts.reduce((text, part, i) => text + escape(values[i - 1]) + part))

/** Static artwork only, never data. */
export const svg = (content: string) => new Markup(content)
export const glyph = (name: string) => svg(icon(name))

/** Open sections by key. A key that is missing uses the default of its section. */
export type Sections = Map<string, boolean>

export const section = (sections: Sections, key: string, byDefault: boolean, summary: Markup, body: unknown, tone = '') =>
  html`<details class="fold ${tone}" data-section="${key}" ${(sections.get(key) ?? byDefault) ? svg('open') : ''}>
    <summary data-focus="${'section:' + key}">${summary}${glyph('next')}</summary>
    ${body}
  </details>`

/** Long text starts short and opens in place. */
export function long(sections: Sections, key: string, text: string, limit: number) {
  if (text.length <= limit) return html`<p class="long"><bdi>${text}</bdi></p>`
  return html`<details class="long" data-section="${key}" ${sections.get(key) ? svg('open') : ''}>
    <summary data-focus="${'section:' + key}"><bdi class="clamp">${text}</bdi></summary>
  </details>`
}

/** An unavailable button keeps the focus, so it is marked instead of disabled. */
export const button = (act: string, label: unknown, { arg = '', style = 'plain', off = false } = {}) =>
  html`<button type="button" class="${style}" data-act="${act}" data-arg="${arg}" data-focus="${[act, arg, style].join(':')}" ${off ? svg('aria-disabled="true"') : ''}>${label}</button>`
