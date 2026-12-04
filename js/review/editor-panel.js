// SEO/editor panel: syncing search metadata fields with the current page,
// the search-result preview, per-field reset, and reading-target display.
// Depends on js/core/utils.js (defaultSeoTitle, defaultMetaDescription, getValue,
// setValue, setText) and js/core/state.js (pageData, currentPageKey, and
// ORIGINAL_DATA — the pristine clone the reset control restores from).

import { ORIGINAL_DATA, currentPageKey, pageData } from '../core/state.js'
import { defaultMetaDescription, defaultSeoTitle, getValue, setText, setValue } from '../core/utils.js'
function statusClass(length, max) {
  return length <= max ? 'ok' : 'warn'
}

/* The two search-metadata fields, described once. `prop` is the page-object
   field the input edits, `editedFlag` the marker js/core/app.js has always set
   beside it, and `fallback` the js/core/utils.js helper that decides what the
   field reads when nothing overrides it. */
const SEO_FIELDS = {
  seoTitle: {
    inputId: 'seoTitleInput',
    resetId: 'seoTitleReset',
    editedFlag: 'seoTitleEdited',
    fallback: defaultSeoTitle,
  },
  metaDescription: {
    inputId: 'metaDescriptionInput',
    resetId: 'metaDescriptionReset',
    editedFlag: 'metaDescriptionEdited',
    fallback: defaultMetaDescription,
  },
}

/**
 * What a search-metadata field reads when the reviewer has not overridden it:
 * the AUTHORED value from ORIGINAL_DATA when the page has one, else the same
 * fallback the page would get today (title + suffix, or the summary).
 *
 * Computed against the original rather than the live page on purpose. The live
 * `page.seoTitle` is exactly what the input handler overwrites, so asking the
 * live page for its "default" after an edit returns the edit — and after the
 * field was CLEARED it returned a synthesized `<title> | San Francisco` in
 * place of an authored `… | SF.gov`, which autosave then persisted as though
 * the reviewer had typed it.
 * @param {string} prop 'seoTitle' | 'metaDescription'
 * @param {string} [key] page key; defaults to the open page
 * @returns {string}
 */
function seoBaseline(prop, key = currentPageKey) {
  const field = SEO_FIELDS[prop]
  const page = pageData[key]
  if (!field || !page) return ''
  const original = ORIGINAL_DATA.pages?.[key] || {}
  return field.fallback({ ...page, [prop]: original[prop] })
}

/**
 * Put the page's own value for `prop` back, dropping the reviewer's override.
 * A page that never authored the field loses the property outright rather than
 * keeping an empty string, so the fallback helper sees the same shape it saw
 * before anyone typed.
 * @param {object} page live page object
 * @param {string} prop 'seoTitle' | 'metaDescription'
 */
function restoreOriginalSeoValue(page, prop) {
  const original = ORIGINAL_DATA.pages?.[currentPageKey] || {}
  if (original[prop] === undefined) delete page[prop]
  else page[prop] = original[prop]
  page[SEO_FIELDS[prop].editedFlag] = false
}

/**
 * Apply one keystroke's worth of a search-metadata input to the open page.
 *
 * An empty field means "no override", NOT "the value is the empty string":
 * Karl has no blank SEO title, and storing '' is what sent every later read
 * through the wrong fallback. So clearing restores the original, and anything
 * else is the reviewer's edit.
 * @param {string} prop 'seoTitle' | 'metaDescription'
 * @param {string} value the input's current value
 */
function applySeoInput(prop, value) {
  const page = pageData[currentPageKey]
  if (!page || !SEO_FIELDS[prop]) return
  if (String(value).trim() === '') {
    restoreOriginalSeoValue(page, prop)
  } else {
    page[prop] = value
    page[SEO_FIELDS[prop].editedFlag] = true
  }
  updateSearchPreview()
}

/**
 * On commit (blur/change), refill a field the reviewer left empty with the
 * value it has fallen back to. Without this the input sat blank beside a
 * counter reading "58 characters" — the preview and the count described a
 * value the field did not show.
 *
 * Deliberately on `change`, not `input`: refilling mid-keystroke would make it
 * impossible to select-all and retype.
 * @param {string} prop 'seoTitle' | 'metaDescription'
 */
function commitSeoField(prop) {
  const field = SEO_FIELDS[prop]
  if (!field || getValue(field.inputId).trim() !== '') return
  setValue(field.inputId, seoBaseline(prop))
  updateSearchPreview()
}

/**
 * Reset one search-metadata field to the page's original value and push the
 * result through the normal persistence path.
 *
 * The `change` event is the point: js/review/ux-improvements.js saves on it, so
 * the reset reaches localStorage through the same door as any other edit
 * rather than through a second write path this module would have to keep in
 * step with the first.
 * @param {string} prop 'seoTitle' | 'metaDescription'
 */
function resetSeoField(prop) {
  const field = SEO_FIELDS[prop]
  const page = pageData[currentPageKey]
  const input = field && document.getElementById(field.inputId)
  if (!page || !input) return
  restoreOriginalSeoValue(page, prop)
  input.value = seoBaseline(prop)
  updateSearchPreview()
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.focus()
}

/**
 * Apply one keystroke of the Page URL field: mirror it into the mockup's
 * address bar and the search preview.
 *
 * Unlike the two SEO fields this never touches the page object. A proposed
 * URL is review data (`url_slug` on the record), read by the exports and the
 * Karl transcript in preference to the authored slug; `page.slug` stays what
 * the source says so "original" always has something to mean. An empty field
 * shows the authored slug, for the same reason an empty SEO title does not
 * mean a blank one.
 * @param {string} value the input's current value
 */
function applyUrlInput(value) {
  const page = pageData[currentPageKey]
  if (!page) return
  const proposed = String(value).trim()
  // Mirrored onto the live page so a re-render shows it; see applyPageContent()
  // in js/mockup/page-render.js for what was lost when it was not.
  if (proposed && proposed !== page.slug) page.proposedSlug = proposed
  else delete page.proposedSlug
  setText('browserUrl', 'https://' + (proposed || page.slug))
  updateSearchPreview()
}

/** On commit, refill an emptied Page URL field with the authored slug. */
function commitUrlField() {
  const page = pageData[currentPageKey]
  if (!page || getValue('urlInput').trim() !== '') return
  setValue('urlInput', page.slug)
  applyUrlInput(page.slug)
}

/**
 * Reset the Page URL to the authored slug, through the same `change`-event
 * persistence door resetSeoField() uses.
 */
function resetUrlField() {
  const page = pageData[currentPageKey]
  const input = document.getElementById('urlInput')
  if (!page || !input) return
  input.value = page.slug
  applyUrlInput(page.slug)
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.focus()
}

/**
 * Show each field's reset control only while the field differs from its
 * baseline. The control doubles as the "edited" marker — its presence is the
 * only on-screen sign that a value is the reviewer's rather than the page's.
 */
function updateSeoResetControls() {
  for (const [prop, field] of Object.entries(SEO_FIELDS)) {
    const button = document.getElementById(field.resetId)
    if (!button) continue
    const value = getValue(field.inputId)
    button.hidden = value.trim() === '' || value === seoBaseline(prop)
  }
  const urlReset = document.getElementById('urlReset')
  if (urlReset) {
    const value = getValue('urlInput')
    urlReset.hidden = value.trim() === '' || value === pageData[currentPageKey]?.slug
  }
}
function updateSearchPreview() {
  const page = pageData[currentPageKey]
  if (!page) return
  const seoTitle = getValue('seoTitleInput') || defaultSeoTitle(page)
  const metaDescription = getValue('metaDescriptionInput') || defaultMetaDescription(page)
  const slug = getValue('urlInput').trim() || page.slug
  setText('seoPreviewTitle', seoTitle)
  setText('seoPreviewUrl', 'https://' + slug)
  setText('seoPreviewDescription', metaDescription)
  const titleStatus = document.getElementById('seoTitleStatus')
  const descStatus = document.getElementById('metaDescriptionStatus')
  setText('seoTitleCount', `${seoTitle.length} characters`)
  setText('metaDescriptionCount', `${metaDescription.length} characters`)
  if (titleStatus) {
    titleStatus.className = statusClass(seoTitle.length, 60)
    titleStatus.textContent = seoTitle.length <= 60 ? 'OK: 60 or fewer' : 'Over 60 characters'
  }
  if (descStatus) {
    descStatus.className = statusClass(metaDescription.length, 110)
    descStatus.textContent =
      metaDescription.length <= 110 ? 'OK: 110 or fewer' : 'Over 110 characters'
  }
  updateSeoResetControls()
}
function syncEditorFields(page) {
  setValue('seoTitleInput', defaultSeoTitle(page))
  setValue('metaDescriptionInput', defaultMetaDescription(page))
  updateSearchPreview()
}
function updateReadingTarget(page) {
  const el = document.getElementById('readingTargetValue')
  if (el && page && page.reading) {
    el.textContent = page.reading
  } else if (el) {
    el.textContent = '\u2014'
  }
}
/* updatePageBadge() is gone with #currentPageBadge. The badge flashed
   "Viewing: <page>" for five seconds after each render — the fourth place the
   open page's name appeared, after the sidebar picker, the sidebar's "Current
   page:" label and the sticky review bar, all three of which are permanent
   rather than transient. */

// Republished as a browser global because js/review/ux-improvements-state-sync.js
// calls it as `window.updateSearchPreview?.()` — an optional call, so that
// module keeps working when the core editor panel is absent. See the longer
// note in js/review/ui-controls.js for why these stay globals rather than imports.
window.updateSearchPreview = updateSearchPreview

export {
  applySeoInput,
  applyUrlInput,
  commitSeoField,
  commitUrlField,
  resetSeoField,
  resetUrlField,
  seoBaseline,
  syncEditorFields,
  updateReadingTarget,
  updateSearchPreview,
}
