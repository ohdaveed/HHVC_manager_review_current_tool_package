/* Manager review: sticky bar, workspace tabs, and decision quick actions.
   Loads after js/review/ux-improvements-state-sync.js. */

import { hasValidPageData } from '../core/utils.js'
;(function mountUxImprovementsWorkspace() {
  const DATA = window.HHVC_DATA
  if (!hasValidPageData(DATA) || !window.reviewState || !window.ReviewUx?.stateSync) return

  const STICKY_BAR_ID = 'reviewStickyBar'
  const WORKSPACE_ID = 'reviewWorkspace'
  // Left-to-right tab order. Help stays LAST — it is the reference panel, not
  // a working one, and a reviewer scanning the strip expects it there.
  //
  // Six tabs became three. Sitemap was cut; AI assist and Status moved into
  // Help as collapsed sections (see the comment on #reviewWorkspaceAdvanced in
  // index.html). Because Help is last, and everything added lands before it,
  // Help's shortcut digit is the one that moves whenever the strip changes — so
  // keep this array, the tab markup in index.html and the 1-3 shortcut cases in
  // js/review/keyboard-shortcuts.js in step with each other.
  const WORKSPACE_TABS = ['overview', 'checks', 'help']
  let workspaceTriggerButton = null

  const { getValue, getDecisionChipClass, escapeHtml, DECISION_LABELS, DECISION_UNDECIDED } =
    window.utils

  /* Every decision EXCEPT the undecided default needs a reviewer name against
     it — a recorded judgement with nobody attached to it is the one state the
     record cannot explain later. Derived from the canonical table in
     js/core/utils.js rather than listing the other four, which is the same list
     under a different name and goes stale the moment a decision is added: a
     new label would silently be treated as not needing a reviewer. */
  const REVIEWER_REQUIRED_DECISIONS = new Set(
    DECISION_LABELS.filter((label) => label !== DECISION_UNDECIDED)
  )

  /**
   * Paint the sticky review bar.
   *
   * @param {string} [pageKey] The page the bar should describe. Pass this
   *   whenever the caller already knows which page is loaded, because the
   *   fallback cannot be trusted during startup: `getCurrentKey()` reads
   *   `#pageSelect.value`, and under View Transitions the initial
   *   `applyPageContent()` runs inside the transition callback — so at
   *   `init()` time the picker can still be sitting on its first `<option>`,
   *   an arbitrary page. The bar was painted once from that stale value and
   *   never repainted until the reviewer navigated, so every load announced
   *   the wrong page beside a correct decision chip (the chip reads the
   *   sidebar, which `applySavedPageState()` had already filled in).
   *   js/review/ux-improvements.js tracks the authoritative key as
   *   `reviewFormPageKey` for exactly this class of bug; this parameter is
   *   how it reaches here.
   */
  function renderStickyBar(pageKey) {
    const bar = document.getElementById(STICKY_BAR_ID)
    if (!bar) return

    const page =
      (pageKey && DATA.pages[pageKey]) || window.ReviewUx.stateSync.getCurrentPage() || {}
    const decision = getValue('reviewDecision') || 'Needs review'
    const chipClass = getDecisionChipClass(decision)
    const stats = window.reviewQueue?.getQueueStats?.() || {
      reviewed: 0,
      total: DATA.order.length,
    }
    const filter = window.reviewQueue?.getFilter?.() || 'All'
    const filterLabel = filter !== 'All' ? filter : ''
    const prevKey = window.reviewQueue?.getAdjacentKey?.(-1, filter)
    const nextKey = window.reviewQueue?.getAdjacentKey?.(1, filter)
    const state = window.reviewState.read()
    const workspaceOpen = Boolean(state.ui.workspace_open)
    const prevNavLabel = filterLabel ? `Previous page (${filterLabel} filter)` : 'Previous page'
    const nextNavLabel = filterLabel ? `Next page (${filterLabel} filter)` : 'Next page'
    const currentKey = pageKey || window.utils.getCurrentKey()

    bar.innerHTML = `
      <div class="review-sticky-bar-main">
        <span class="status-chip ${chipClass}">${escapeHtml(decision)}</span>
        <p class="review-sticky-bar-title">${escapeHtml(page.title || currentKey)}</p>
        ${filterLabel ? `<span class="review-sticky-bar-filter">Filter: ${escapeHtml(filterLabel)}</span>` : ''}
      </div>
      <nav class="review-sticky-bar-actions">
        <span class="review-sticky-bar-progress">${stats.reviewed}/${stats.total} reviewed</span>
        <button type="button" class="review-sticky-btn" data-sticky-action="prev"${prevKey ? '' : ' disabled'} aria-label="${escapeHtml(prevNavLabel)}">Previous</button>
        <button type="button" class="review-sticky-btn" data-sticky-action="next"${nextKey ? '' : ' disabled'} aria-label="${escapeHtml(nextNavLabel)}">Next</button>
        <button type="button" class="review-sticky-btn primary" data-sticky-action="toggle-workspace" aria-expanded="${workspaceOpen ? 'true' : 'false'}">
          ${workspaceOpen ? 'Hide workspace' : 'Show workspace'}
        </button>
      </nav>
    `
  }

  function setWorkspaceTab(tabId) {
    if (!WORKSPACE_TABS.includes(tabId)) tabId = 'overview'

    const tabs = document.querySelectorAll('[data-workspace-tab]')
    const panels = document.querySelectorAll('[data-workspace-panel]')

    tabs.forEach((tab) => {
      const isSelected = tab.getAttribute('data-workspace-tab') === tabId
      tab.setAttribute('aria-selected', isSelected ? 'true' : 'false')
      // Roving tabindex: Tab lands on the active tab, arrows move between tabs.
      tab.tabIndex = isSelected ? 0 : -1
    })

    panels.forEach((panel) => {
      const isActive = panel.getAttribute('data-workspace-panel') === tabId
      panel.hidden = !isActive
      /* tabindex="0", not "-1". These panels scroll — the Checks panel runs
         well past a viewport on a page with many rules — and a scrollable
         region that is not in the tab order cannot be scrolled by a keyboard
         user at all: there is no way to put the caret inside it. That is
         WCAG 2.1 AA (axe's `scrollable-region-focusable`), and it went unseen
         because no accessibility scan opened this tab. "0" still allows the
         programmatic focus "-1" was chosen for, so the focus management on tab
         switch is unaffected; it only adds the stop a keyboard user needs. */
      if (isActive) panel.setAttribute('tabindex', '0')
      else panel.removeAttribute('tabindex')
    })

    if (tabId === 'overview') {
      window.reviewQueue?.mountQueueOnTabOpen?.()
    }

    if (tabId === 'checks') {
      window.ReviewUx?.stateSync?.renderPageChecksPanel?.()
    }

    if (tabId === 'help') {
      window.refreshDashboardGuidance?.()
      // Both of these used to be tabs of their own and mounted when their tab
      // opened. They now live inside Help as collapsed <details>, so Help's
      // opening is the event that has to mount them — a reviewer expanding one
      // must not find an empty box. Mounting both on Help open rather than on
      // each disclosure's toggle keeps the two panels' own init-time catch-up
      // (mountWorkspacePanelIfOpen) working unchanged.
      window.__mountAiAssistOnTabOpen?.()
      window.__mountReviewOpsOnTabOpen?.()
      window.__mountPageRegistryOnTabOpen?.()
    }

    window.reviewState.update((state) => {
      state.ui.workspace_tab = tabId
      return state
    })
  }

  /**
   * Put the DOM into the open or closed state, without touching saved state.
   *
   * Every caller that shows the workspace has to do all three of these, and the
   * onboarding path below used to do two of them inline — which is exactly how
   * it came to miss the third: `.workspace-docked` is what grows the `.app`
   * grid's third column, so a first-run reviewer got an open panel that the
   * grid had made no room for, and it wrapped underneath the sidebar instead of
   * docking. Sharing one function is what stops the next addition here from
   * being missed in the same place.
   * @param {boolean} isOpen
   * @returns {Element|null} the workspace element, or null if it is absent
   */
  function applyWorkspaceVisibility(isOpen) {
    const workspace = document.getElementById(WORKSPACE_ID)
    if (!workspace) return null

    workspace.hidden = !isOpen
    // The grid only carries a third column while the panel is open, so a closed
    // workspace gives its width back to the mockup rather than leaving a gap.
    // See the block comment on .review-workspace in css/dashboard.css.
    document.querySelector('.app')?.classList.toggle('workspace-docked', isOpen)

    const toggleButton = document.querySelector('[data-sticky-action="toggle-workspace"]')
    if (toggleButton) {
      toggleButton.setAttribute('aria-expanded', isOpen ? 'true' : 'false')
      toggleButton.textContent = isOpen ? 'Hide workspace' : 'Show workspace'
    }

    return workspace
  }

  /* ---------------------------------------------------------------------
     Resizing the docked panel
     ---------------------------------------------------------------------
     The panel's width is the grid's third track, `minmax(340px, 30vw)` by
     default (css/dashboard.css). A reviewer's own width overrides it through
     the `--workspace-width` custom property on `.app`, which that rule reads.

     Narrower is always safe. WIDER is where the layout can break: the mockup
     refuses to shrink past its min-content floor — on purpose, since
     squeezing it misrepresents the page under review — so a panel dragged too
     wide slides over it. That is the exact overlap the 1700px breakpoint
     exists to prevent, so the clamp below is measured from the live layout
     rather than computed from a remembered floor: apply the width, look for
     overlap, give it back. */
  const WORKSPACE_MIN_WIDTH = 340
  const WORKSPACE_KEY_STEP = 24
  const DOCKED_MEDIA = '(min-width: 1701px)'

  /** @returns {boolean} true while the panel is open AND in the three-column layout */
  function isWorkspaceDocked() {
    const workspace = document.getElementById(WORKSPACE_ID)
    return Boolean(workspace && !workspace.hidden && window.matchMedia(DOCKED_MEDIA).matches)
  }

  /**
   * Apply a panel width, clamped to what the layout can actually hold.
   * @param {number|null} width CSS pixels, or null for the stylesheet default
   * @returns {number|null} the width actually applied
   */
  function applyWorkspaceWidth(width) {
    const app = document.querySelector('.app')
    const workspace = document.getElementById(WORKSPACE_ID)
    const resizer = document.getElementById('workspaceResizer')
    if (!app || !workspace) return null
    if (width === null || !Number.isFinite(width)) {
      app.style.removeProperty('--workspace-width')
    } else {
      // Never wider than the space beside the sidebar: past that the grid
      // overflows the viewport, the panel's left edge stops tracking its
      // width, and the overlap measured below stops meaning anything.
      const sidebarWidth = document.querySelector('.sidebar')?.getBoundingClientRect().width || 0
      let next = Math.max(
        WORKSPACE_MIN_WIDTH,
        Math.min(Math.round(width), Math.floor(window.innerWidth - sidebarWidth))
      )
      app.style.setProperty('--workspace-width', `${next}px`)
      // Only measurable while docked; in the stacked layout the property is
      // ignored by the grid and there is nothing to overlap.
      const shell = document.querySelector('.browser-shell')
      const canvas = document.querySelector('.canvas')
      if (isWorkspaceDocked() && shell && canvas) {
        // The mockup keeps the canvas's own right padding as its gutter, so
        // "overlap" starts where the panel eats into that, not at contact.
        const gutter = parseFloat(getComputedStyle(canvas).paddingRight) || 0
        // A few passes rather than one: while the mockup is still above its
        // floor it shrinks as the panel grows, so one subtraction can
        // undershoot. It converges as soon as the mockup stops giving way.
        for (let pass = 0; pass < 4 && next > WORKSPACE_MIN_WIDTH; pass += 1) {
          const overlap =
            shell.getBoundingClientRect().right + gutter - workspace.getBoundingClientRect().left
          if (overlap <= 0.5) break
          next = Math.max(WORKSPACE_MIN_WIDTH, Math.floor(next - overlap))
          app.style.setProperty('--workspace-width', `${next}px`)
        }
      }
    }
    const applied = Math.round(workspace.getBoundingClientRect().width)
    if (resizer) {
      resizer.setAttribute('aria-valuemin', String(WORKSPACE_MIN_WIDTH))
      resizer.setAttribute('aria-valuenow', String(applied))
      resizer.setAttribute('aria-valuetext', `${applied} pixels wide`)
    }
    return width === null ? null : applied
  }

  /** Save the reviewer's panel width (or its absence) under state.ui. */
  function persistWorkspaceWidth(width) {
    window.reviewState.update((state) => {
      if (width === null) delete state.ui.workspace_width
      else state.ui.workspace_width = width
      return state
    })
  }

  /**
   * Wire the splitter on the panel's left edge: drag, arrow keys, and
   * double-click or Enter to return to the default width.
   *
   * The width is persisted on release rather than per pointer move — a drag
   * is dozens of moves, and each state write re-serialises every review.
   */
  function initWorkspaceResizer() {
    const resizer = document.getElementById('workspaceResizer')
    if (!resizer || resizer.dataset.bound === 'true') return
    resizer.dataset.bound = 'true'

    const widthFromPointer = (event) => window.innerWidth - event.clientX
    let dragging = false

    resizer.addEventListener('pointerdown', (event) => {
      if (!isWorkspaceDocked()) return
      dragging = true
      resizer.setPointerCapture(event.pointerId)
      // Without this the drag selects mockup text as it crosses the canvas.
      event.preventDefault()
    })
    resizer.addEventListener('pointermove', (event) => {
      if (dragging) applyWorkspaceWidth(widthFromPointer(event))
    })
    const endDrag = (event) => {
      if (!dragging) return
      dragging = false
      persistWorkspaceWidth(applyWorkspaceWidth(widthFromPointer(event)))
    }
    resizer.addEventListener('pointerup', endDrag)
    resizer.addEventListener('pointercancel', endDrag)

    resizer.addEventListener('dblclick', () => {
      applyWorkspaceWidth(null)
      persistWorkspaceWidth(null)
    })

    resizer.addEventListener('keydown', (event) => {
      if (!isWorkspaceDocked()) return
      const current = document.getElementById(WORKSPACE_ID).getBoundingClientRect().width
      let next
      // The panel is on the right, so its left edge moving LEFT makes it wider.
      if (event.key === 'ArrowLeft') next = current + WORKSPACE_KEY_STEP
      else if (event.key === 'ArrowRight') next = current - WORKSPACE_KEY_STEP
      else if (event.key === 'Home') next = WORKSPACE_MIN_WIDTH
      else if (event.key === 'End') next = window.innerWidth
      else if (event.key === 'Enter') next = null
      else return
      event.preventDefault()
      // The arrow keys are also the global previous/next-page shortcuts, and
      // js/review/keyboard-shortcuts.js listens on `document` for anything
      // inside the workspace. Left to bubble, every nudge of the splitter
      // also turned the page — and the render dropped focus off the splitter,
      // so the second press did nothing at all.
      event.stopPropagation()
      persistWorkspaceWidth(applyWorkspaceWidth(next))
    })

    // A saved width was clamped against the viewport it was set in. Re-clamp
    // when the window changes, or a width chosen on a wide monitor overlaps
    // the mockup on a narrower one.
    window.addEventListener('resize', restoreWorkspaceWidth)
  }

  /** Re-apply the saved width, if any, against the current layout. */
  function restoreWorkspaceWidth() {
    const saved = window.reviewState.read().ui.workspace_width
    applyWorkspaceWidth(typeof saved === 'number' ? saved : null)
  }

  function setWorkspaceOpen(isOpen) {
    const workspace = applyWorkspaceVisibility(isOpen)
    if (!workspace) return

    window.reviewState.update((state) => {
      state.ui.workspace_open = isOpen
      if (isOpen && !state.ui.workspace_tab) state.ui.workspace_tab = 'overview'
      return state
    })
    // The clamp can only measure a visible panel, so a saved width is applied
    // each time the panel opens rather than once at startup.
    if (isOpen) restoreWorkspaceWidth()

    if (isOpen) {
      const state = window.reviewState.read()
      setWorkspaceTab(state.ui.workspace_tab || 'overview')
      const selectedTab = document.querySelector('[data-workspace-tab][aria-selected="true"]')
      selectedTab?.focus()
      // No scrollIntoView any more. Opening the workspace used to scroll the
      // reviewer more than nine screens down to reach it, away from the page
      // they were reviewing. Docked, it is already beside them — and on the
      // narrow-screen fallback below 1400px, focusing the selected tab brings
      // it into view without commandeering the scroll position.
    } else if (workspaceTriggerButton && document.contains(workspaceTriggerButton)) {
      workspaceTriggerButton.focus()
    }
  }

  function toggleWorkspace() {
    const state = window.reviewState.read()
    setWorkspaceOpen(!state.ui.workspace_open)
  }

  function maybeShowWorkspaceOnboarding() {
    const state = window.reviewState.read()
    if (state.ui.workspace_onboarding_seen) return

    const hasExistingUsage =
      Object.keys(state.pages || {}).length > 0 || Boolean(state.ui.workspace_tab)

    if (hasExistingUsage) {
      window.reviewState.update((nextState) => {
        nextState.ui.workspace_onboarding_seen = true
        return nextState
      })
      return
    }

    window.reviewState.update((nextState) => {
      nextState.ui.workspace_onboarding_seen = true
      nextState.ui.workspace_open = true
      nextState.ui.workspace_tab = 'overview'
      return nextState
    })

    // Deliberately applyWorkspaceVisibility rather than setWorkspaceOpen: the
    // reviewState.update above has already recorded workspace_open, and
    // setWorkspaceOpen would also move focus to the selected tab, which on a
    // first run steals it from the page the reviewer just landed on.
    applyWorkspaceVisibility(true)

    setWorkspaceTab('overview')
    if (typeof window.showToast === 'function') {
      window.showToast(
        'Review workspace opened — use Overview for site-wide triage or Page checks for the open page.',
        'info'
      )
    }
  }

  window.reviewWorkspace = {
    setTab: setWorkspaceTab,
    setOpen: setWorkspaceOpen,
    toggle: toggleWorkspace,
    WORKSPACE_TABS,
  }

  function handleStickyBarClick(event) {
    const button = event.target.closest('[data-sticky-action]')
    if (!button || button.disabled) return

    const action = button.getAttribute('data-sticky-action')
    const filter = window.reviewQueue?.getFilter?.() || 'All'

    if (action === 'prev') {
      const key = window.reviewQueue?.getAdjacentKey?.(-1, filter)
      if (key) window.renderPage?.(key)
      return
    }

    if (action === 'next') {
      const key = window.reviewQueue?.getAdjacentKey?.(1, filter)
      if (key) window.renderPage?.(key)
      return
    }

    if (action === 'toggle-workspace') {
      workspaceTriggerButton = button
      toggleWorkspace()
    }
  }

  function initWorkspaceTabs() {
    const tablist = document.getElementById('reviewWorkspaceTabs')
    if (!tablist || tablist.dataset.bound === 'true') return
    tablist.dataset.bound = 'true'

    tablist.addEventListener('click', (event) => {
      const tab = event.target.closest('[data-workspace-tab]')
      if (!tab) return
      setWorkspaceTab(tab.getAttribute('data-workspace-tab') || 'overview')
    })

    tablist.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      const tabs = Array.from(tablist.querySelectorAll('[data-workspace-tab]'))
      const currentIndex = tabs.indexOf(document.activeElement)
      if (currentIndex === -1) return

      event.preventDefault()
      let nextIndex = currentIndex
      if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length
      if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length
      if (event.key === 'Home') nextIndex = 0
      if (event.key === 'End') nextIndex = tabs.length - 1

      const nextTab = tabs[nextIndex]
      nextTab.focus()
      setWorkspaceTab(nextTab.getAttribute('data-workspace-tab') || 'overview')
    })

    const stickyBar = document.getElementById(STICKY_BAR_ID)
    stickyBar?.addEventListener('click', handleStickyBarClick)
    initWorkspaceResizer()

    const state = window.reviewState.read()
    setWorkspaceOpen(Boolean(state.ui.workspace_open))
    if (state.ui.workspace_open) {
      setWorkspaceTab(state.ui.workspace_tab || 'overview')
    }
  }

  function updateDecisionQuickActions() {
    const current = getValue('reviewDecision') || 'Needs review'
    document.querySelectorAll('#decisionQuickActions [data-decision]').forEach((button) => {
      const isActive = button.getAttribute('data-decision') === current
      button.setAttribute('aria-pressed', isActive ? 'true' : 'false')
    })
    updateDecisionReasonPrompt()
  }

  function initDecisionQuickActions() {
    const group = document.getElementById('decisionQuickActions')
    if (!group || group.dataset.bound === 'true') return
    group.dataset.bound = 'true'

    group.addEventListener('click', (event) => {
      const button = event.target.closest('[data-decision]')
      if (!button) return
      applyDecisionToCurrentPage(button.getAttribute('data-decision'))
    })

    document.getElementById('reviewerInput')?.addEventListener('input', () => {
      clearReviewerDecisionError()
    })

    // A review cannot have happened in the future. `max` does not block typing
    // one, but it greys those days out of the picker and marks the field
    // :invalid, which is as much as a native date input offers.
    document.getElementById('reviewDateInput')?.setAttribute('max', window.utils.today())
    document.getElementById('reviewDateInput')?.addEventListener('input', () => {
      reviewDateTypedForKey = window.utils.getCurrentKey()
    })

    updateDecisionQuickActions()
  }

  function clearReviewerDecisionError() {
    const input = document.getElementById('reviewerInput')
    const error = document.getElementById('reviewerDecisionError')
    input?.removeAttribute('aria-invalid')
    if (error) {
      error.hidden = true
      error.textContent = ''
    }
  }

  function validateReviewerForDecision(decision) {
    if (!REVIEWER_REQUIRED_DECISIONS.has(decision)) {
      clearReviewerDecisionError()
      return true
    }

    const input = document.getElementById('reviewerInput')
    const error = document.getElementById('reviewerDecisionError')
    if (String(input?.value || '').trim()) {
      clearReviewerDecisionError()
      return true
    }

    input?.setAttribute('aria-invalid', 'true')
    if (error) {
      error.textContent = 'Enter your name or initials before recording this decision.'
      error.hidden = false
    }
    input?.focus()
    return false
  }

  /* The two decisions that send a page back. Each is an instruction to
     someone else, so each needs to say what to do — a Blocked page with empty
     notes tells the author nothing but that they are stuck. */
  const REASON_EXPECTED_DECISIONS = new Set(['Revise and resubmit', 'Blocked'])

  /**
   * Whether the open page's decision is one that should carry a reason and
   * currently carries none. Either free-text field counts: a blocker written
   * under "Risks or blockers" is a reason.
   * @returns {boolean}
   */
  function isDecisionReasonMissing() {
    if (!REASON_EXPECTED_DECISIONS.has(getValue('reviewDecision'))) return false
    return !getValue('reviewNotes').trim() && !getValue('reviewRisks').trim()
  }

  /**
   * Show or clear the "add a reason" prompt under Decision notes.
   *
   * A prompt, deliberately not a gate like the reviewer-name check. A name is
   * typed once and stays; a reason is written AFTER the decision it explains,
   * so refusing the chip until notes exist would force reviewers to work
   * backwards — and would break the queue's bulk actions and the `b`/`r`
   * shortcuts, which set these decisions with no notes field in reach. So the
   * decision is recorded, and the gap stays visible until it is filled,
   * including when the page is reopened later.
   *
   * Runs on every refreshUx(), so text is only written when it changes: a
   * role="status" region re-announces on each write.
   */
  function updateDecisionReasonPrompt() {
    const prompt = document.getElementById('reviewReasonPrompt')
    const notes = document.getElementById('reviewNotes')
    if (!prompt || !notes) return
    const missing = isDecisionReasonMissing()
    const text = missing
      ? `"${getValue('reviewDecision')}" needs a reason. Say what has to change, here or under Risks or blockers.`
      : ''
    if (prompt.textContent !== text) prompt.textContent = text
    prompt.hidden = !missing
    if (missing) notes.setAttribute('aria-invalid', 'true')
    else notes.removeAttribute('aria-invalid')
  }

  /** How a history entry's `updated_by` tag reads to a reviewer. */
  const HISTORY_SOURCE_LABELS = {
    decision: 'sidebar',
    action: 'review queue',
    import: 'import',
    sync: 'sync',
    undo: 'undo',
    local: 'this browser',
  }

  /**
   * Render the open page's review history into the sidebar.
   *
   * Read-only by construction: `history[]` is append-only and
   * js/review/review-merge.js is the only thing that ever writes an entry.
   * This lists what is there, newest first, and offers no control that could
   * change it.
   *
   * Only the list is rebuilt, never the `<details>` around it, so a reviewer
   * who has it open keeps it open across the refreshes every keystroke
   * triggers. The rebuild itself is skipped when nothing changed, for the
   * same reason.
   * @param {string} [pageKey] defaults to the open page; see renderStickyBar()
   *   for why callers pass it during startup
   */
  function renderReviewHistory(pageKey) {
    const details = document.getElementById('reviewHistory')
    const list = document.getElementById('reviewHistoryList')
    const summary = document.getElementById('reviewHistorySummary')
    if (!details || !list || !summary) return
    const key = pageKey || window.utils.getCurrentKey()
    const history = window.reviewState.read().pages?.[key]?.history
    const rounds = Array.isArray(history) ? history : []
    details.hidden = rounds.length === 0
    const signature = `${key}:${rounds.length}:${rounds.at(-1)?.timestamp || ''}`
    if (list.dataset.signature === signature) return
    list.dataset.signature = signature
    summary.textContent = `Review history (${rounds.length} round${rounds.length === 1 ? '' : 's'})`
    list.innerHTML = [...rounds]
      .reverse()
      .map((round) => {
        const when = new Date(round.timestamp)
        const whenLabel = Number.isNaN(when.getTime())
          ? ''
          : when.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
        const source = HISTORY_SOURCE_LABELS[round.updated_by] || round.updated_by || ''
        const byline = [round.reviewer, source && `via ${source}`].filter(Boolean).join(', ')
        return `
          <li class="review-history-round">
            <span class="review-history-decision">${escapeHtml(round.decision || '')}</span>
            <span class="review-history-meta">${escapeHtml(whenLabel)}${
              byline ? ` \u00b7 ${escapeHtml(byline)}` : ''
            }</span>
            ${round.notes ? `<p class="review-history-notes">${escapeHtml(round.notes)}</p>` : ''}
            ${
              round.risks_or_blockers
                ? `<p class="review-history-notes">Risks: ${escapeHtml(round.risks_or_blockers)}</p>`
                : ''
            }
          </li>`
      })
      .join('')
  }

  // The page key whose review date the reviewer typed during this visit to it.
  // Set by the date field's own `input` event (programmatic setValue() writes
  // fire none), and compared against the open page, so it expires on
  // navigation and on reload without anything having to clear it.
  let reviewDateTypedForKey = null

  /**
   * Date a new decision today when the date field is only showing the LAST
   * round's date.
   *
   * Opening a reviewed page loads its saved `review_date` into the field, so a
   * decision changed weeks later was exported under the old date while
   * `history[]` correctly logged the new one.
   *
   * A date the reviewer typed on this visit is left alone — backdating to the
   * meeting a decision was made in is a real use. That has to be tracked
   * rather than inferred by comparing the field against the saved record:
   * autosave persists a typed date on blur, so by the time a chip is clicked
   * the deliberate date and the stale one are both "equal to what is saved".
   */
  function refreshStaleReviewDate() {
    const input = document.getElementById('reviewDateInput')
    if (!input) return
    const { getCurrentKey, today } = window.utils
    const key = getCurrentKey()
    if (reviewDateTypedForKey === key) return
    if (window.reviewState.read().pages?.[key]?.review_date) input.value = today()
  }

  function applyDecisionToCurrentPage(decision) {
    const select = document.getElementById('reviewDecision')
    if (!select || !decision) return
    if (!validateReviewerForDecision(decision)) return false
    if (select.value === decision) return

    refreshStaleReviewDate()
    select.value = decision
    // Reuse the existing persistence path bound to the select's change event.
    select.dispatchEvent(new Event('change', { bubbles: true }))
    // Put the cursor where the reason goes. After the dispatch, so the prompt
    // the refresh just rendered is what a screen reader meets on arrival.
    if (isDecisionReasonMissing()) document.getElementById('reviewNotes')?.focus()
    if (typeof window.showToast === 'function') {
      const tone = decision === 'Blocked' || decision === 'Revise and resubmit' ? 'warn' : 'success'
      const nextKey = window.reviewQueue?.getNextNeedsReviewKey?.()
      let toastAction = null
      if (nextKey && typeof window.renderPage === 'function') {
        toastAction = {
          label: 'Next Actionable Page',
          callback: () => window.renderPage(nextKey),
        }
      }
      window.showToast(`Decision set: ${decision}`, tone, toastAction)
    }
    return true
  }

  window.reviewDecisions = {
    set: applyDecisionToCurrentPage,
    validateReviewerForDecision,
  }

  window.ReviewUx = window.ReviewUx || {}
  window.ReviewUx.workspace = {
    renderStickyBar,
    renderReviewHistory,
    setWorkspaceTab,
    setWorkspaceOpen,
    toggleWorkspace,
    maybeShowWorkspaceOnboarding,
    handleStickyBarClick,
    initWorkspaceTabs,
    updateDecisionQuickActions,
    initDecisionQuickActions,
    clearReviewerDecisionError,
    validateReviewerForDecision,
    applyDecisionToCurrentPage,
  }
})()
