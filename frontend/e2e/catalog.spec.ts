import { expect, test, type Page } from '@playwright/test'
import { createMeetingType, unique } from './support/api'

// The catalog always has the demo meeting types that `php artisan e2e:prepare` (and the Docker entrypoint)
// seed; the other specs create meeting types of their own, so the assertions only require what a test
// expects to be present.

const catalogCard = (page: Page, name: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })

const expectDemoMeetingTypes = async (page: Page) => {
  const intro = catalogCard(page, 'Знакомство')
  await expect(intro).toContainText('30 мин')
  await expect(intro).toContainText('Короткий звонок, чтобы познакомиться и обсудить задачу')

  const consultation = catalogCard(page, 'Консультация')
  await expect(consultation).toContainText('1 ч')
  await expect(consultation).toContainText('Подробный разбор вашего вопроса')
}

test('Гость с главной попадает в каталог и видит демо-Типы встреч', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Записаться' }).first().click()

  await expect(page).toHaveURL('/book')
  await expect(page.getByRole('heading', { level: 1, name: 'Выберите тип встречи' })).toBeVisible()
  await expectDemoMeetingTypes(page)
})

test('Тип встречи, созданный Владельцем, появляется в конце каталога', async ({
  page,
  request,
}) => {
  const meetingType = await createMeetingType(request, {
    name: unique('Воркшоп'),
    durationMinutes: 240,
    description: 'Первая строка\nВторая строка',
  })

  await page.goto('/book')
  const card = catalogCard(page, meetingType.name)
  await expect(card).toContainText('4 ч')
  await expect(card.getByText('Первая строка')).toHaveCSS('white-space', 'pre-line')
  await expect(page.getByRole('list').getByRole('listitem').last()).toContainText(meetingType.name)
})

// The tag excludes the test from .github/workflows/browser-check.yml, which allows no stubbed API.
test('при ошибке загрузки каталога Гость видит сообщение и загружает его снова кнопкой «Повторить» @stubbed-api', async ({
  page,
}) => {
  // The only stubbed response of the suite: the backend cannot be made to fail on demand.
  await page.route('**/api/meeting-types', (route) =>
    route.fulfill({
      status: 500,
      json: { code: 'internal_error', message: 'Внутренняя ошибка сервера.' },
    }),
  )
  await page.goto('/book')

  await expect(page.getByText('Не удалось загрузить типы встреч')).toBeVisible()
  await expect(catalogCard(page, 'Знакомство')).toHaveCount(0)

  await page.unroute('**/api/meeting-types')
  await page.getByRole('button', { name: 'Повторить' }).click()

  await expectDemoMeetingTypes(page)
  await expect(page.getByText('Не удалось загрузить типы встреч')).toHaveCount(0)
})

test('каталог открывается по прямой ссылке и переживает перезагрузку', async ({ page }) => {
  await page.goto('/book')
  await expectDemoMeetingTypes(page)

  await page.reload()
  await expectDemoMeetingTypes(page)
})

test('на неизвестной странице Гость видит «Страница не найдена» и ссылку в каталог', async ({
  page,
}) => {
  for (const load of [() => page.goto('/no-such-page/nested'), () => page.reload()]) {
    await load()
    await expect(page.getByRole('heading', { level: 1, name: 'Страница не найдена' })).toBeVisible()
  }

  await page.getByRole('link', { name: 'Перейти в каталог' }).click()
  await expect(page).toHaveURL('/book')
  await expectDemoMeetingTypes(page)
})
