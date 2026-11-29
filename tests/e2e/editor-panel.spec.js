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
})
