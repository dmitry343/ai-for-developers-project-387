import { expect, test } from '@playwright/test'

const bookLinkName = 'Записаться'
const serviceName = 'Календарь звонков'

test('главная рассказывает о сервисе и ведёт к бронированию', async ({ page }) => {
  await page.goto('/')

  await expect(
    page.getByRole('heading', { level: 1, name: 'Забронируйте встречу в удобное время' }),
  ).toBeVisible()
  await expect(
    page.getByRole('paragraph').filter({ hasText: 'Выберите подходящий тип встречи' }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Как это работает' })).toBeVisible()
  await expect(
    page.getByRole('list', { name: 'Как это работает' }).getByRole('listitem'),
  ).toHaveCount(3)

  const bookLinks = page.getByRole('link', { name: bookLinkName })
  await expect(bookLinks).toHaveCount(2)
  await expect(bookLinks.first()).toBeInViewport()

  // The technical backend status indicator was removed from the UI.
  await expect(page.getByText(/^Backend:/)).toHaveCount(0)
})

for (const position of ['first', 'last'] as const) {
  test(`кнопка «Записаться» (${position}) ведёт в каталог Типов встреч`, async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: bookLinkName })[position]().click()

    await expect(page).toHaveURL('/book')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Выберите тип встречи' }),
    ).toBeVisible()
  })
}

for (const path of ['/', '/book']) {
  test(`название сервиса в шапке ${path} ведёт на главную`, async ({ page }) => {
    await page.goto(path)
    await page.getByRole('banner').getByRole('link', { name: serviceName }).click()

    await expect(page).toHaveURL('/')
  })
}

test('страницы на русском и с собственным заголовком вкладки', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
  await expect(page).toHaveTitle(serviceName)

  await page.goto('/book')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
  await expect(page).toHaveTitle(`Типы встреч — ${serviceName}`)
})

test.describe('на ширине телефона', () => {
  test.use({ viewport: { width: 360, height: 740 } })

  test('кнопка «Записаться» видна без прокрутки', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('link', { name: bookLinkName }).first()).toBeInViewport()
  })

  for (const path of ['/', '/book']) {
    test(`${path} без горизонтальной прокрутки`, async ({ page }) => {
      await page.goto(path)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })
  }
})
