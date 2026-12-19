import { expect, test } from '@playwright/test'

const guestPages = ['/', '/book', '/book/intro']
const ownerPages = ['/owner/meetings', '/owner/meeting-types']
const pages = [...guestPages, ...ownerPages]

const sectionLinks = [
  ...guestPages.map((path) => ({
    path,
    name: 'Для владельца',
    href: '/owner',
    other: 'Для гостя',
  })),
  ...ownerPages.map((path) => ({ path, name: 'Для гостя', href: '/book', other: 'Для владельца' })),
]

for (const { path, name, href, other } of sectionLinks) {
  test(`в шапке ${path} справа ссылка «${name}» на ${href}`, async ({ page }) => {
    await page.goto(path)
    const banner = page.getByRole('banner')
    const sectionLink = banner.getByRole('link', { name })
    await expect(sectionLink).toHaveAttribute('href', href)
    await expect(banner.getByRole('link', { name: other })).toHaveCount(0)

    const logo = banner.getByRole('link', { name: 'Календарь звонков' })
    const linkBox = await sectionLink.boundingBox()
    const logoBox = await logo.boundingBox()
    expect(linkBox!.x).toBeGreaterThan(logoBox!.x + logoBox!.width)
  })
}

test('ссылка в шапке ведёт из раздела Гостя к Владельцу и обратно', async ({ page }) => {
  await page.goto('/book')
  const banner = page.getByRole('banner')

  await banner.getByRole('link', { name: 'Для владельца' }).click()
  await expect(page).toHaveURL('/owner/meetings')
  await expect(page.getByRole('heading', { level: 1, name: 'Предстоящие встречи' })).toBeVisible()

  await banner.getByRole('link', { name: 'Для гостя' }).click()
  await expect(page).toHaveURL('/book')
  await expect(page.getByRole('heading', { level: 1, name: 'Выберите тип встречи' })).toBeVisible()
  await expect(banner.getByRole('link', { name: 'Для владельца' })).toHaveAttribute(
    'href',
    '/owner',
  )
})

test.describe('тёмная тема по системной настройке', () => {
  test.use({ colorScheme: 'dark' })

  test('включается, когда система в тёмной теме', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  })
})

test.describe('светлая тема по системной настройке', () => {
  test.use({ colorScheme: 'light' })

  test('остаётся светлой, когда система в светлой теме', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
    await expect(page.locator('html')).toHaveClass(/\blight\b/)
  })
})

for (const path of pages) {
  test(`${path} не обращается к внешним сервисам (шрифты, иконки)`, async ({ page, baseURL }) => {
    const external: string[] = []
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (url.protocol.startsWith('http') && url.origin !== new URL(baseURL!).origin) {
        external.push(request.url())
      }
    })

    await page.goto(path)
    await page.waitForLoadState('networkidle')
    // Icons are inlined from the local Lucide bundle as data URIs, not fetched at runtime.
    const icon = page.getByRole('banner').locator('.iconify').first()
    await expect(icon).toBeVisible()
    const mask = await icon.evaluate((element) => getComputedStyle(element).maskImage)
    expect(mask).toMatch(/^url\("data:image\/svg\+xml/)

    expect(external).toEqual([])
  })
}
