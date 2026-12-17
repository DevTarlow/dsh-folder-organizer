/**
 * Presentation constants and the region's stylesheet.
 *
 * Every surface, border, and text colour is a `--dsw-alias-*` theme token, so
 * light/dark and every shipped theme work without a second palette. The accent
 * colours are the one deliberate exception: they are the user's data (a folder's
 * chosen colour) and are applied only to a glyph, a dot, or a drop line.
 *
 * The stylesheet is a single string rendered inside the component tree, so
 * unmounting the region removes it and no global CSS is registered.
 *
 * @module dsh-folder-organizer/client/theme
 */

/** One muted accent. */
export interface Accent {
  readonly id: string
  readonly label: string
  readonly value: string
}

/** The curated accent palette; muted enough to read on either theme. */
export const ACCENTS: readonly Accent[] = [
  { id: 'slate', label: 'Slate', value: '#7a8794' },
  { id: 'blue', label: 'Blue', value: '#5b8fd6' },
  { id: 'teal', label: 'Teal', value: '#3fa4a0' },
  { id: 'green', label: 'Green', value: '#66a663' },
  { id: 'amber', label: 'Amber', value: '#cfa23f' },
  { id: 'orange', label: 'Orange', value: '#d3803f' },
  { id: 'rose', label: 'Rose', value: '#cf6b7f' },
  { id: 'violet', label: 'Violet', value: '#9a7bd0' },
]

/**
 * Resolve a stored accent id to its CSS value.
 * @param id - Stored accent id.
 * @returns The colour, or undefined for the theme default.
 */
export function accentValue(id: string | undefined): string | undefined {
  if (id === undefined) return undefined
  return ACCENTS.find(accent => accent.id === id)?.value
}

/** The region stylesheet. Class names are prefixed `dfo-` and never global. */
export const STYLES = `
.dfo-root {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  color: var(--dsw-alias-label-primary);
  font-size: 13.5px;
  line-height: 1.4;
}
.dfo-header {
  display: flex;
  align-items: center;
  gap: var(--dsh-sidebar-label-gap, 6px);
  padding: 4px var(--dsh-sidebar-inline-padding, 8px) 4px var(--dsh-sidebar-row-padding, 12px);
  min-height: 32px;
}
.dfo-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--dsw-alias-label-secondary);
}
.dfo-header-actions { display: flex; align-items: center; gap: 2px; flex: 0 0 auto; }
.dfo-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dfo-icon-btn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.dfo-icon-btn[aria-expanded="true"] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.dfo-icon-btn:focus-visible,
.dfo-btn:focus-visible,
.dfo-menu-item:focus-visible,
.dfo-swatch:focus-visible,
.dfo-glyph:focus-visible,
.dfo-picker-item:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dfo-list:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; border-radius: 8px; }
.dfo-search {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0 var(--dsh-sidebar-inline-padding, 8px) 4px;
  padding: 0 6px;
  min-height: 26px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-1);
}
.dfo-search:focus-within { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary); }
.dfo-input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  outline: none;
}
.dfo-input::placeholder { color: var(--dsw-alias-label-secondary); }
.dfo-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0 4px 8px;
  scrollbar-width: thin;
}
.dfo-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 32px;
  padding: 2px 6px 2px calc(var(--dsh-sidebar-row-padding, 12px) + var(--dfo-depth, 0) * 12px);
  border-radius: 6px;
  cursor: default;
  user-select: none;
}
.dfo-row:hover { background: var(--dsw-alias-bg-layer-2); }
.dfo-row[data-active="true"] { box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l2); }
.dfo-row[data-drop="inside"] {
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary);
}
.dfo-row[data-drop="before"]::before,
.dfo-row[data-drop="after"]::after {
  content: '';
  position: absolute;
  left: calc(var(--dsh-sidebar-row-padding, 12px) + var(--dfo-depth, 0) * 12px);
  right: 4px;
  height: 2px;
  border-radius: 1px;
  background: var(--dsw-alias-brand-primary);
}
.dfo-row[data-drop="before"]::before { top: -1px; }
.dfo-row[data-drop="after"]::after { bottom: -1px; }
.dfo-twisty {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dfo-twisty:hover { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.dfo-twisty-spacer { flex: 0 0 auto; width: 16px; height: 16px; }
.dfo-leading {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dfo-leading:hover { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.dfo-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dfo-row--folder > .dfo-name { font-weight: 600; }
.dfo-row--session > .dfo-name { color: var(--dsw-alias-label-secondary); font-size: 13px; }
.dfo-row--session:hover > .dfo-name { color: var(--dsw-alias-label-primary); }
.dfo-row[data-archived="true"] { opacity: 0.55; }
.dfo-row[data-blank="true"] > .dfo-name { color: var(--dsw-alias-brand-primary); }
/* The Session being viewed keeps a quiet full-width band, the same token the
   shipped browser uses for its selected row. The selector ties with
   .dfo-row:hover on specificity and comes later, so hovering the row does not
   erase it. */
.dfo-row--session[data-current="true"] { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2)); }
.dfo-row--session[data-current="true"] > .dfo-name { color: var(--dsw-alias-label-primary); }
.dfo-row--more { color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dfo-row--suggestion { color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dfo-row--suggestion > .dfo-name { font-size: 12px; }
.dfo-row--suggestion:hover > .dfo-name { color: var(--dsw-alias-label-primary); }
.dfo-row--more > .dfo-more-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  font-size: 12.5px;
}
.dfo-row--more > .dfo-more-label:hover { color: var(--dsw-alias-label-primary); }
.dfo-meta {
  flex: 0 0 auto;
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary);
}
.dfo-rule {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  color: var(--dsw-alias-brand-primary);
}
.dfo-badge {
  flex: 0 0 auto;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  line-height: 16px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.dfo-pulse {
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-state-success-primary);
  animation: dfo-pulse 1.6s ease-in-out infinite;
}
.dfo-dot {
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.dfo-dot--running { background: var(--dsw-alias-state-success-primary); }
.dfo-dot--pending { background: var(--dsw-alias-state-warn-primary); }
.dfo-dot--unread { background: var(--dsw-alias-brand-primary); }
.dfo-dot--failed { background: var(--dsw-alias-state-error-primary); }
@keyframes dfo-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.8); }
}
@media (prefers-reduced-motion: reduce) {
  .dfo-pulse { animation: none; }
}
.dfo-unfiled {
  margin: 6px 4px 0;
  padding: 4px 4px 2px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.dfo-unfiled > .dfo-row { color: var(--dsw-alias-label-secondary); font-weight: 600; }
.dfo-popover {
  position: fixed;
  z-index: 1000;
  min-width: 180px;
  max-width: 300px;
  padding: 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.18));
  color: var(--dsw-alias-label-primary);
}
.dfo-popover-title {
  padding: 4px 6px;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--dsw-alias-label-secondary);
}
.dfo-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dfo-menu-item:hover { background: var(--dsw-alias-bg-layer-2); }
.dfo-menu-item:disabled { opacity: 0.5; cursor: default; }
.dfo-menu-item--danger { color: var(--dsw-alias-state-error-primary); }
.dfo-menu-sep { height: 1px; margin: 4px 4px; background: var(--dsw-alias-border-l1); }
.dfo-scroll { max-height: 240px; overflow-y: auto; }
.dfo-glyph-grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 2px; padding: 2px; }
.dfo-glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}
.dfo-glyph:hover { background: var(--dsw-alias-bg-layer-2); }
.dfo-glyph[aria-pressed="true"] {
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary);
}
.dfo-emoji { line-height: 1; }
.dfo-swatches { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px 6px; }
.dfo-swatch {
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
}
.dfo-swatch[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--dsw-alias-bg-overlay), 0 0 0 3px var(--dsw-alias-brand-primary); }
.dfo-swatch--reset {
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l2);
}
.dfo-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.32));
  backdrop-filter: var(--dsw-mask-blur, blur(2px));
}
.dfo-modal {
  width: min(420px, 100%);
  max-height: min(78vh, 640px);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--dsw-elevation-prominent, 0 16px 48px rgba(0, 0, 0, 0.24));
  color: var(--dsw-alias-label-primary);
}
.dfo-modal h2 { margin: 0; font-size: 16px; font-weight: 600; }
.dfo-modal p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.dfo-field { display: flex; flex-direction: column; gap: 4px; }
.dfo-field > label { font-size: 11.5px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dfo-text-input {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
}
.dfo-text-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dfo-hint { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dfo-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 2px; }
.dfo-btn {
  min-height: 28px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  cursor: pointer;
}
.dfo-btn:hover { background: var(--dsw-alias-bg-layer-2); }
.dfo-btn--primary {
  border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-brand-primary);
  background: transparent;
  font-weight: 600;
}
.dfo-btn--danger { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); background: transparent; }
.dfo-btn:disabled { opacity: 0.5; cursor: default; }
.dfo-picker-list { display: flex; flex-direction: column; gap: 1px; }
.dfo-picker-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dfo-picker-item:hover { background: var(--dsw-alias-bg-layer-2); }
.dfo-picker-item[aria-selected="true"] { box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary); }
.dfo-quiet { color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.dfo-empty { padding: 12px 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dfo-warn { color: var(--dsw-alias-state-warn-primary); font-size: 11.5px; }
.dfo-shadow-folders { display: flex; flex-wrap: wrap; gap: 2px 8px; margin-top: 3px; }
.dfo-shadow-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
.dfo-shadow-link:hover { text-decoration-thickness: 2px; }
.dfo-shadow-link:disabled { opacity: 0.5; cursor: default; }
.dfo-shadow-link:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dfo-error { color: var(--dsw-alias-state-error-primary); font-size: 11.5px; }
.dfo-banner {
  margin: 0 var(--dsh-sidebar-inline-padding, 8px) 4px;
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2);
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
}
.dfo-rail { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 4px 0; }
.dfo-rail .dfo-icon-btn { width: 36px; height: 36px; }
.dfo-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
.dfo-counts { display: flex; flex-direction: column; gap: 2px; max-height: 180px; overflow-y: auto; }
.dfo-count-row { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
.dfo-count-row > span:last-child { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
`
