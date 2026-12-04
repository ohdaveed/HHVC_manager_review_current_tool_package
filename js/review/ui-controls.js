// General UI chrome: toasts, sidebar collapse/scroll persistence, the page
// picker dropdown with its filter and per-page decision labels, and the review
// checklist. Depends on js/core/state.js (pageOrder, pageData, currentPageKey)
// and js/core/utils.js (escapeHtml, DECISION_UNDECIDED).

import { currentPageKey, pageData, pageOrder } from '../core/state.js'
import { DECISION_UNDECIDED, escapeHtml } from '../core/utils.js'
/**
 * Show a transient toast, optionally with one action button.
 *
 * `action` was a real gap rather than a new feature: js/review/ux-improvements-workspace.js
 * has always passed a third argument offering a "Next Actionable Page" jump
 * after a decision, and `css/styles.css`'s `.toast .toast-action` has always
 * styled it \u2014 but this function only ever declared two parameters, so the
 * object was silently dropped and the button never rendered. Two parallel
 * sessions built the two halves and neither learned about the other.
 *
 * Deliberately ONE action, not a list: the toast self-dismisses after 4s, and
 * anything a reviewer needs longer than that to decide on does not belong here
 * (which is why queue undo lives in the bulk bar instead).
 * `action.className`/`action.dataset` are an additive extension for
 * js/editing/inline-content-edit.js's one-step-undo toast (Task 7): its e2e coverage
 * and its own CSS both need to find/style the generated button by a specific
 * marker (`data-inline-edit-undo` / `.inline-edit-undo-action`), and DOM APIs
 * make that safe to add without touching how `message` itself is rendered.
 * `message` still always goes through `el.textContent`, never `innerHTML` —
 * several existing callers (e.g. js/sync/review-state-sync.js's sync-failure
 * toasts) interpolate externally-supplied strings straight into it, and this
 * function must keep treating that text as inert.
 * @param {string} message
 * @param {string} [type] extra class, e.g. 'success' | 'error'
 * @param {{label: string, callback: () => void, className?: string, dataset?: Record<string, string>}} [action]
 */
function showToast(message, type, action) {
  const container = document.getElementById('toastContainer')
  if (!container) return
  const el = document.createElement('div')
  el.className = 'toast' + (type ? ' ' + type : '')
  el.textContent = message
  // A non-empty STRING label, not merely a truthy one: showToast is published on
  // window, so `action` is caller-supplied, and any other type would reach
  // textContent below and render as '[object Object]' — a button a reviewer
  // cannot interpret is worse than no button.
  if (
    action &&
    typeof action.label === 'string' &&
    action.label.trim() &&
    typeof action.callback === 'function'
  ) {
    const actionBtn = document.createElement('button')
    actionBtn.type = 'button'
    actionBtn.className = 'toast-action' + (action.className ? ' ' + action.className : '')
    // textContent, not innerHTML \u2014 the label is caller-supplied.
    actionBtn.textContent = action.label
    if (action.dataset && typeof action.dataset === 'object') {
      for (const [key, value] of Object.entries(action.dataset)) {
        actionBtn.dataset[key] = value
      }
    }
    actionBtn.addEventListener('click', () => {
      // Dismiss first: the callback usually navigates, and a toast left behind
      // describes the page the reviewer just left.
      el.remove()
      action.callback()
    })
    el.appendChild(actionBtn)
  }
  const close = document.createElement('button')
  close.className = 'toast-close'
  close.textContent = '\u00d7'
  close.setAttribute('aria-label', 'Dismiss')
  close.addEventListener('click', () => el.remove())
  el.appendChild(close)
  container.appendChild(el)
  setTimeout(() => {
    if (el.parentNode) el.remove()
  }, 4000)
}
/**
 * Write one sidebar preference into `state.ui`.
 *
 * Callers check for a real change first. Restoring a saved preference sets
 * the same DOM state the listeners below watch, so an unguarded write would
 * answer every restore with a redundant save of what was just read.
 *
 * `window.reviewState` is optional-chained because it is published by
 * js/review/review-state-store.js, part of the review layer this core module
 * must keep working without: no store means the preference simply is not kept.
 * @param {(ui: object) => void} mutate applies the change to `state.ui`
 */
function persistSidebarPref(mutate) {
  window.reviewState?.update?.((state) => {
    state.ui = state.ui || {}
    mutate(state.ui)
    return state
  })
}

/**
 * Collapse or expand the left sidebar.
 *
 * One function sets every signal that has to agree: the layout class, the
 * toggle's accessible name and `aria-expanded`, and `inert` on the sidebar
 * itself. `inert` is the load-bearing one. A collapsed sidebar is only
 * `width: 0; overflow: hidden` in CSS, which hides it from sight and from
 * nothing else — thirty controls stayed in the tab order and the accessibility
 * tree, so Tab from the toggle landed on an invisible `<summary>`.
 *
 * The glyph is NOT swapped here. css/styles.css already rotates the toggle
 * 180° under `.sidebar-collapsed`; swapping the character as well rotated the
 * swapped arrow back, so the collapsed toggle pointed left, away from the
 * panel it would open.
 * @param {boolean} collapsed
 * @param {{persist?: boolean}} [options] persist defaults to true; the restore
 *   path passes false so it does not save what it just read
 */
function setSidebarCollapsed(collapsed, { persist = true } = {}) {
  const app = document.querySelector('.app')
  const btn = document.getElementById('sidebarToggle')
  if (!app || !btn) return
  const next = Boolean(collapsed)
  app.classList.toggle('sidebar-collapsed', next)
  btn.setAttribute('aria-label', next ? 'Expand sidebar' : 'Collapse sidebar')
  btn.setAttribute('aria-expanded', next ? 'false' : 'true')
  const sidebar = document.querySelector('.sidebar')
  if (sidebar) sidebar.inert = next
  if (!persist) return
  if (window.reviewState?.read?.().ui?.sidebar_collapsed === next) return
  persistSidebarPref((ui) => {
    ui.sidebar_collapsed = next
  })
}
function toggleSidebar() {
  const app = document.querySelector('.app')
  if (!app) return
  setSidebarCollapsed(!app.classList.contains('sidebar-collapsed'))
}

/**
 * Restore the sidebar's saved layout and start recording changes to it.
 *
 * Collapse state and which sections are open used to reset on every load while
 * the workspace next door remembered both its open state and its tab; a
 * reviewer who works with Search metadata open had to reopen it per session.
 * Stored under `state.ui` beside `workspace_open`, so it travels with the
 * other workspace prefs and never with review content.
 *
 * Only `<details>` carrying `data-sidebar-section` take part. Sections mounted
 * later by other modules (the optional sync settings) have no stable key here
 * and are left alone rather than keyed by position, which a new section would
 * silently shift.
 *
 * Called from applySavedUiPreferences() in
 * js/review/ux-improvements-state-sync.js, once `window.reviewState` exists.
 */
function initSidebarPrefs() {
  const ui = window.reviewState?.read?.().ui || {}
  if (typeof ui.sidebar_collapsed === 'boolean') {
    setSidebarCollapsed(ui.sidebar_collapsed, { persist: false })
  }
  const savedSections =
    ui.sidebar_sections && typeof ui.sidebar_sections === 'object' ? ui.sidebar_sections : {}
  document.querySelectorAll('.sidebar details[data-sidebar-section]').forEach((details) => {
    const name = details.dataset.sidebarSection
    if (typeof savedSections[name] === 'boolean') details.open = savedSections[name]
    if (details.dataset.prefBound === 'true') return
    details.dataset.prefBound = 'true'
    // `toggle` also fires for the programmatic `open` write above; the
    // equality check is what keeps that from becoming a save.
    details.addEventListener('toggle', () => {
      const stored = window.reviewState?.read?.().ui?.sidebar_sections?.[name]
      if (stored === details.open) return
      persistSidebarPref((nextUi) => {
        nextUi.sidebar_sections = { ...nextUi.sidebar_sections, [name]: details.open }
      })
    })
  })
}
// Sidebar scroll position and the per-page checklist toggles below are
// intentionally kept in sessionStorage rather than window.reviewState
// (js/review/ux-improvements.js's localStorage-backed review data): they're
// ephemeral viewport/UI positions scoped to this browser tab, not review
// content worth persisting across restarts or exporting.
function saveSidebarScroll() {
  const sb = document.querySelector('.sidebar')
  if (sb) sessionStorage.setItem('sidebarScroll', String(sb.scrollTop))
}
function restoreSidebarScroll() {
  const saved = sessionStorage.getItem('sidebarScroll')
  if (saved !== null)
    requestAnimationFrame(() => {
      const sb = document.querySelector('.sidebar')
      if (sb) sb.scrollTop = parseInt(saved, 10)
    })
}
function buildPageSelect() {
  const select = document.getElementById('pageSelect')
  if (!select) return
  // The optgroups, and the prefix stripped off a menu label, are both derived
  // from js/core/page-registry-data.js's ALLOWED_PAGE_TYPES rather than restated
  // here. That module is the one place the five grouping types are declared —
  // it constrains the reviewer's new-page form to exactly them — and it loads
  // at js/main.js:97, before this file. Three copies of one enum is how the
  // picker and the add-page form come to disagree about which types group
  // correctly. Read off `window` because that module is deliberately
  // import-free (see its own header) and publishes no ES export to import.
  const groupTypes = window.pageRegistryData?.ALLOWED_PAGE_TYPES || [
    'Topic',
    'Transaction',
    'Resource Collection',
    'Campaign',
    'Information',
  ]
  // A Map, not an object literal: its keys are page types read out of page
  // data, and a Map has no prototype for one of them to collide with.
  const groups = new Map(groupTypes.map((type) => [type, []]))
  // Array order decides optgroup order, so the fallback list above is ordered
  // to match. A page with NO type lands in Information.
  //
  // A page whose type is real but outside the list gets an optgroup of its
  // own, appended in first-seen order. Those used to land in Information too,
  // which filed the Agency page, the About us page and the Report under a
  // heading naming a different Karl content type — in a picker whose whole
  // grouping exists to say which type a page is. The add-page form stays
  // limited to the listed five; that is a rule about what a reviewer may
  // CREATE, and says nothing about how an authored page is labelled.
  const fallbackType = groupTypes.includes('Information')
    ? 'Information'
    : groupTypes[groupTypes.length - 1]
  pageOrder.forEach(([key]) => {
    const pageType = pageData[key]?.type
    if (pageType && !groups.has(pageType)) groups.set(pageType, [])
  })
  // Page types are plain words today; escaping them keeps a future type
  // containing a regex metacharacter from silently changing what is stripped.
  const typeAlternatives = [...groups.keys()]
    .map((type) => type.replace(/[^A-Za-z0-9 ]/g, '\\$&'))
    .join('|')
  const labelPrefixPattern = new RegExp('^(' + typeAlternatives + '):\\s*')
  pageOrder.forEach(([key, label]) => {
    const type = pageData[key]?.type || fallbackType
    groups.get(type).push([key, label.replace(labelPrefixPattern, '')])
  })
  select.innerHTML = [...groups.entries()]
    .map(
      ([type, items]) =>
        '<optgroup label="' +
        escapeHtml(type) +
        ' pages">' +
        /* The KEY is escaped too, not just the label. This used to be the one
           place in the codebase that interpolated a page key into innerHTML
           raw, which was safe only while every key was a hardcoded identifier
           in a pages/*.js file. Reviewer-added pages (js/core/page-registry.js) put
           keys in localStorage, where a hand-edited or imported blob can carry
           anything — so this now matches js/review/review-queue-render.js, which
           escapes its row keys at all three of its interpolation sites.
           js/core/page-registry-data.js additionally constrains an added key to a
           bare identifier; this is the braces to that belt. */
        items
          .map(
            ([k, l]) =>
              // data-label keeps the bare menu label, so decoratePageSelect()
              // can re-derive the visible text without parsing a decision
              // suffix back off it.
              '<option value="' +
              escapeHtml(k) +
              '" data-label="' +
              escapeHtml(l) +
              '">' +
              escapeHtml(l) +
              '</option>'
          )
          .join('') +
        '</optgroup>'
    )
    .join('')
  // A rebuild drops the selection; put it back on the open page before
  // decorating, because the decoration never hides the selected option and
  // would otherwise protect whichever option happened to come first.
  if (currentPageKey && pageData[currentPageKey]) select.value = currentPageKey
  decoratePageSelect()
}

/**
 * Refresh the picker's per-page decision labels and apply the filter box.
 *
 * Two jobs in one pass because they share the loop and must agree: a filter
 * that matches on "blocked" has to see the same decision the label prints.
 *
 * Options are updated IN PLACE rather than rebuilt. `getCurrentKey()` — the
 * tool's answer to "which page is open" — is `#pageSelect.value`, so a rebuild
 * that dropped or changed the selected option mid-session would misfile the
 * next review write under another page. For the same reason the selected
 * option is never hidden, whatever the filter says.
 *
 * A non-matching option is both `hidden` and `disabled`: `hidden` removes it
 * from the list in Chromium and Firefox, and `disabled` is what keeps arrow
 * keys from landing on it in a browser that ignores `hidden` on `<option>`.
 *
 * The decision comes from `window.reviewState`, optional-chained like every
 * other reach from this core module into the review layer: without the store
 * the picker simply shows bare titles. `Needs review` adds no suffix — it is
 * the default every page starts in, and labelling all 34 with it would bury
 * the pages that have actually been decided.
 */
function decoratePageSelect() {
  const select = document.getElementById('pageSelect')
  if (!select) return
  const savedPages = window.reviewState?.read?.().pages || {}
  const query = (document.getElementById('pageFilterInput')?.value || '').trim().toLowerCase()
  let shown = 0
  // Matches other than the open page: what Enter can actually take you to.
  let openable = 0
  for (const option of select.options) {
    const label = option.dataset.label ?? option.textContent
    const decision = savedPages[option.value]?.decision
    const decided = decision && decision !== DECISION_UNDECIDED ? decision : ''
    const text = decided ? `${label} \u2014 ${decided}` : label
    if (option.textContent !== text) option.textContent = text
    const haystack = [label, option.value, option.parentElement?.label, decided || DECISION_UNDECIDED]
      .join(' ')
      .toLowerCase()
    const matches = !query || haystack.includes(query)
    const visible = matches || option.selected
    option.hidden = !visible
    option.disabled = !visible
    if (matches) shown += 1
    if (matches && !option.selected) openable += 1
  }
  for (const group of select.querySelectorAll('optgroup')) {
    group.hidden = [...group.children].every((option) => option.hidden)
  }
  const status = document.getElementById('pageFilterStatus')
  if (status) {
    const text = query
      ? `${shown} of ${select.options.length} pages match` +
        (openable ? '. Press Enter to open the first.' : '.')
      : ''
    if (status.textContent !== text) status.textContent = text
    status.hidden = !text
  }
}

/**
 * Wire the filter box above the page picker.
 *
 * Enter opens the first match, so filtering is a complete keyboard path:
 * `/`, type, Enter. It goes through the picker's own `change` event rather
 * than calling renderPage, so it takes exactly the route a mouse selection
 * takes — including the pre-navigation flush of unsaved sidebar edits.
 * Escape clears the filter; a second Escape is left to the browser.
 */
function initPageFilter() {
  const input = document.getElementById('pageFilterInput')
  const select = document.getElementById('pageSelect')
  if (!input || !select || input.dataset.bound === 'true') return
  input.dataset.bound = 'true'
  input.addEventListener('input', decoratePageSelect)
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && input.value) {
      event.preventDefault()
      input.value = ''
      decoratePageSelect()
      return
    }
    if (event.key !== 'Enter') return
    event.preventDefault()
    const query = input.value.trim()
    if (!query) return
    // Skips the selected option: it stays listed whether or not it matches,
    // and "open the page that is already open" is not what Enter promises.
    const first = [...select.options].find((option) => !option.hidden && !option.selected)
    if (!first) return
    select.value = first.value
    input.value = ''
    select.dispatchEvent(new Event('change', { bubbles: true }))
    decoratePageSelect()
  })
}
function initChecklist() {
  document.querySelectorAll('.checklist .check').forEach((el, i) => {
    if (el.dataset.bound === 'true') return
    el.dataset.bound = 'true'
    el.setAttribute('role', 'checkbox')
    el.setAttribute('aria-checked', el.classList.contains('unchecked') ? 'false' : 'true')

    function toggleCheck() {
      el.classList.toggle('unchecked')
      const checked = !el.classList.contains('unchecked')
      el.setAttribute('aria-checked', checked ? 'true' : 'false')
      if (currentPageKey)
        sessionStorage.setItem('check_' + currentPageKey + '_' + i, checked ? '1' : '0')
    }

    el.addEventListener('click', toggleCheck)
    el.addEventListener('keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      toggleCheck()
    })
  })
}
function applyChecklistState(key) {
  document.querySelectorAll('.checklist .check').forEach((el, i) => {
    const saved = sessionStorage.getItem('check_' + key + '_' + i)
    if (saved === '0') el.classList.add('unchecked')
    else el.classList.remove('unchecked')
    el.setAttribute('aria-checked', el.classList.contains('unchecked') ? 'false' : 'true')
  })
}

/* Republished as browser globals, not just module exports.

   Under the old classic-<script> model every top-level function in this file
   was automatically a property of `window`, and two callers still depend on
   that rather than on importing:

   - `toggleSidebar` is invoked from an inline handler in index.html
     (`onclick="window.toggleSidebar?.()"`), which is plain HTML and has no
     way to reach a module scope.
   - `showToast` is called through `window.showToast?.(...)` by five of the
     self-mounting review/UX modules. They reach for it optionally on purpose:
     each is designed to degrade to silence rather than throw if the core
     failed to load, which an import would turn into a hard load-time failure.

   `buildPageSelect` joins them for a different reason: js/core/page-registry.js has
   to rebuild the picker after adding or deleting a page, and cannot import it.
   This module imports js/core/state.js, which imports js/core/page-registry.js, so an
   import there would close the cycle. Reaching it through `window` keeps the
   dependency one-directional, and the optional call there degrades to "the
   picker is stale until the next load" rather than throwing.

   Assigning them here preserves both behaviors exactly. */
window.toggleSidebar = toggleSidebar
// `setSidebarCollapsed` and `initSidebarPrefs` are called optionally by two of
// the IIFE layers (keyboard-shortcuts.js expands the sidebar before focusing
// the picker; ux-improvements-state-sync.js restores the saved layout), for
// the same degrade-to-silence reason as `showToast` above.
window.setSidebarCollapsed = setSidebarCollapsed
window.initSidebarPrefs = initSidebarPrefs
window.showToast = showToast
window.buildPageSelect = buildPageSelect
// Called optionally from js/review/ux-improvements.js's refreshUx(), so a
// decision made anywhere — sidebar, queue, import, sync — reaches the picker's
// labels through the one refresh every such path already ends in.
window.decoratePageSelect = decoratePageSelect

export {
  applyChecklistState,
  buildPageSelect,
  decoratePageSelect,
  initChecklist,
  initPageFilter,
  initSidebarPrefs,
  restoreSidebarScroll,
  saveSidebarScroll,
  setSidebarCollapsed,
  showToast,
  toggleSidebar,
}
