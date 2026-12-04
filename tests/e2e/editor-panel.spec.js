const { test, expect } = require('@playwright/test')
const {
  gotoFresh,
  readState,
  selectPage,
  settleDebounce,
  openSearchMetadata,
} = require('./helpers')

test.describe('editor panel (search metadata)', () => {
  test('typing an SEO title updates the preview and character count', async ({ page }) => {
    await gotoFresh(page)
    await openSearchMetadata(page)

    await page.fill('#seoTitleInput', 'Custom SEO title')

    await expect(page.locator('#seoPreviewTitle')).toHaveText('Custom SEO title')
    await expect(page.locator('#seoTitleCount')).toHaveText('16 characters')
    await expect(page.locator('#seoTitleStatus')).toHaveClass('ok')
  })

  test('over-limit SEO title and meta description flip status to warn', async ({ page }) => {
    await gotoFresh(page)
    await openSearchMetadata(page)

    await page.fill('#seoTitleInput', 'x'.repeat(61))
    await expect(page.locator('#seoTitleStatus')).toHaveClass('warn')
    await expect(page.locator('#seoTitleStatus')).toHaveText('Over 60 characters')

    await page.fill('#metaDescriptionInput', 'y'.repeat(111))
    await expect(page.locator('#metaDescriptionStatus')).toHaveClass('warn')
    await expect(page.locator('#metaDescriptionStatus')).toHaveText('Over 110 characters')
  })

  test('edited SEO fields persist to saved review state', async ({ page }) => {
    await gotoFresh(page)
    await openSearchMetadata(page)

    await page.fill('#seoTitleInput', 'Persisted SEO title')
    await page.fill('#metaDescriptionInput', 'Persisted meta description')
    await page.dispatchEvent('#metaDescriptionInput', 'change')
    await settleDebounce(page)

    const state = await readState(page)
    expect(state.pages.pestsTopic?.seo_title).toBe('Persisted SEO title')
    expect(state.pages.pestsTopic?.meta_description).toBe('Persisted meta description')
  })

  test('fields resync to the new page defaults on page change', async ({ page }) => {
    await gotoFresh(page)
    await openSearchMetadata(page)

    await page.fill('#seoTitleInput', 'Only for the agency page')
    await page.dispatchEvent('#seoTitleInput', 'change')
    await settleDebounce(page)

    await selectPage(page, 'rodentsReport')

    const value = await page.inputValue('#seoTitleInput')
    expect(value).not.toBe('Only for the agency page')
    expect(value.length).toBeGreaterThan(0)
  })

  test('search preview URL reflects the current page slug', async ({ page }) => {
    await gotoFresh(page)
    const slug = await page.evaluate(() => window.HHVC_PAGES.pestsTopic.slug)
    await expect(page.locator('#seoPreviewUrl')).toHaveText(`https://${slug}`)

    await selectPage(page, 'payFee')
    const paySlug = await page.evaluate(() => window.HHVC_PAGES.payFee.slug)
    await expect(page.locator('#seoPreviewUrl')).toHaveText(`https://${paySlug}`)
  })

  // The page under test must AUTHOR an seoTitle: the defect was that clearing
  // the field swapped an authored value for the synthesized `<title> | San
  // Francisco` fallback, which is only distinguishable where the two differ.
  // Derived from the page data rather than named, so a content edit that
  // removes one page's seoTitle picks another instead of failing here.
  async function pageWithAuthoredSeoTitle(page) {
    return page.evaluate(() => {
      const [key, data] = Object.entries(window.ORIGINAL_DATA.pages).find(
        ([, p]) => p.seoTitle && p.seoTitle !== `${p.title} | San Francisco`
      )
      return { key, seoTitle: data.seoTitle }
    })
  }

  test('clearing the SEO title restores the authored value instead of a fallback', async ({
    page,
  }) => {
    await gotoFresh(page)
    const { key, seoTitle } = await pageWithAuthoredSeoTitle(page)
    await selectPage(page, key)
    await openSearchMetadata(page)

    await page.fill('#seoTitleInput', 'A temporary edit')
    await page.fill('#seoTitleInput', '')
    await page.locator('#seoTitleInput').blur()
    await settleDebounce(page)

    await expect(page.locator('#seoTitleInput')).toHaveValue(seoTitle)
    await expect(page.locator('#seoPreviewTitle')).toHaveText(seoTitle)
    await expect(page.locator('#seoTitleCount')).toHaveText(`${seoTitle.length} characters`)
    expect((await readState(page)).pages[key]?.seo_title).toBe(seoTitle)

    await page.reload()
    await page.waitForSelector('#mockPage h1')
    await expect(page.locator('#seoTitleInput')).toHaveValue(seoTitle)
  })

  test('the reset control appears only for an edited field and restores the original', async ({
    page,
  }) => {
    await gotoFresh(page)
    const { key, seoTitle } = await pageWithAuthoredSeoTitle(page)
    await selectPage(page, key)
    await openSearchMetadata(page)

    await expect(page.locator('#seoTitleReset')).toBeHidden()
    await expect(page.locator('#metaDescriptionReset')).toBeHidden()

    await page.fill('#seoTitleInput', 'Edited by the reviewer')
    await expect(page.locator('#seoTitleReset')).toBeVisible()
    await expect(page.locator('#metaDescriptionReset')).toBeHidden()
    await page.locator('#seoTitleInput').blur()
    await settleDebounce(page)
    expect((await readState(page)).pages[key]?.seo_title).toBe('Edited by the reviewer')

    await page.click('#seoTitleReset')
    await settleDebounce(page)

    await expect(page.locator('#seoTitleInput')).toHaveValue(seoTitle)
    await expect(page.locator('#seoTitleReset')).toBeHidden()
    expect((await readState(page)).pages[key]?.seo_title).toBe(seoTitle)
  })

  test('a proposed page URL is saved with the review and survives a reload', async ({ page }) => {
    await gotoFresh(page)
    await openSearchMetadata(page)
    const authored = await page.evaluate(() => window.HHVC_PAGES.pestsTopic.slug)
    await expect(page.locator('#urlInput')).toHaveValue(authored)
    await expect(page.locator('#urlReset')).toBeHidden()

    await page.fill('#urlInput', 'sf.gov/a-proposed-address')
    await expect(page.locator('#browserUrl')).toHaveText('https://sf.gov/a-proposed-address')
    await expect(page.locator('#seoPreviewUrl')).toHaveText('https://sf.gov/a-proposed-address')
    await page.locator('#urlInput').blur()
    await settleDebounce(page)
    expect((await readState(page)).pages.pestsTopic.url_slug).toBe('sf.gov/a-proposed-address')
    // The page's own slug is review-independent source data and is not edited.
    expect(await page.evaluate(() => window.HHVC_PAGES.pestsTopic.slug)).toBe(authored)

    await page.reload()
    await page.waitForSelector('[data-sticky-action="toggle-workspace"]')
    await expect(page.locator('#urlInput')).toHaveValue('sf.gov/a-proposed-address')
    await expect(page.locator('#browserUrl')).toHaveText('https://sf.gov/a-proposed-address')

    await page.click('#urlReset')
    await settleDebounce(page)
    await expect(page.locator('#urlInput')).toHaveValue(authored)
    await expect(page.locator('#browserUrl')).toHaveText(`https://${authored}`)
    expect((await readState(page)).pages.pestsTopic.url_slug).toBe(authored)
  })

  test('a page URL still in the debounce window is filed under the page it was typed on', async ({
    page,
  }) => {
    await gotoFresh(page)
    await openSearchMetadata(page)

    // No blur and no settle: the switch has to flush it, under the OUTGOING key.
    await page.fill('#urlInput', 'sf.gov/typed-then-switched')
    await page.selectOption('#pageSelect', 'payFee')
    const paySlug = await page.evaluate(() => window.HHVC_PAGES.payFee.slug)
    await expect(page.locator('#browserUrl')).toHaveText(`https://${paySlug}`)
    await settleDebounce(page)

    const state = await readState(page)
    expect(state.pages.pestsTopic.url_slug).toBe('sf.gov/typed-then-switched')
    // The render moves focus off the field, and the browser answers with a
    // `change` for the old keystrokes. That must not create a record for the
    // page that merely opened.
    expect(state.pages.payFee).toBeUndefined()
    await expect(page.locator('#urlInput')).toHaveValue(paySlug)
  })
})
