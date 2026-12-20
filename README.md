# Календарь звонков (продолжение)


[![hexlet-check](https://github.com/dmitry343/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/dmitry343/ai-for-developers-project-387/actions)

Интегрируйте работу агентов в GitHub проект

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers
Как это должно работать: https://files.hexlet.app/a/2ipc5m

Работающее приложение: <https://calendar-calls-p7xv.onrender.com/>

## Происхождение

Приложение и инженерное окружение перенесены из первого проекта
[dmitry343/ai-for-developers-project-386](https://github.com/dmitry343/ai-for-developers-project-386), исходный коммит [`d1ccf07`](https://github.com/dmitry343/ai-for-developers-project-386/commit/d1ccf0720a5545eb6fbee393f6c87bc39ba0b274).
История Git, Issues, PR и исследовательские ветки остались там:

- спецификация бронирования: [dmitry343/ai-for-developers-project-386#45](https://github.com/dmitry343/ai-for-developers-project-386/issues/45);
- карта решений: [dmitry343/ai-for-developers-project-386#6](https://github.com/dmitry343/ai-for-developers-project-386/issues/6);
- [тикеты](https://github.com/dmitry343/ai-for-developers-project-386/issues?q=is%3Aissue) и [pull requests](https://github.com/dmitry343/ai-for-developers-project-386/pulls?q=is%3Apr);
- [исследовательские ветки и прототипы](https://github.com/dmitry343/ai-for-developers-project-386/branches/all) (`research/*`, `prototype/*`).

Архитектурные решения перенесены вместе с кодом: [`docs/adr/`](docs/adr/). Новые задачи ведутся в
[Issues этого репозитория](https://github.com/dmitry343/ai-for-developers-project-387/issues).

## Быстрый запуск

Подготовка окружения описана в разделе «Установка». После неё, в двух терминалах:

```bash
mise run dev:backend    # API на http://localhost:8000
mise run dev:frontend   # приложение на http://localhost:3000
```

Или одним контейнером, без установки зависимостей (подробнее в разделе «Запуск в Docker»):

```bash
docker build -t calendar-calls .
docker run --rm -e PORT=8080 -p 8080:8080 -v calendar-data:/data calendar-calls   # http://localhost:8080
```

## Сценарий использования

### Владелец

1. Создаёт тип встречи, указывая название, описание и длительность.
2. Просматривает список созданных типов встреч.
3. Просматривает список предстоящих забронированных встреч всех типов.

### Гость

1. Открывает каталог доступных типов встреч.
2. Выбирает подходящий тип встречи.
3. Выбирает дату в пределах ближайших 14 календарных дней.
4. Выбирает свободное время и подтверждает бронирование.
5. Встреча появляется в списке предстоящих встреч владельца, а занятое время
   становится недоступным для других бронирований.

## Ограничения

- В приложении предусмотрен один владелец календаря.
- Длительность слота соответствует длительности типа встречи.
- Пересечение встреч запрещено, включая одновременные запросы.
- Следующая встреча может начинаться сразу после окончания предыдущей.
- Регистрация, авторизация и интеграции с внешними календарями
  не предусмотрены.

**Известное ограничение: раздел Владельца открыт без авторизации.** Страницы `/owner/meetings` и
`/owner/meeting-types`, а также API `GET /api/meetings` (Предстоящие встречи) и `POST /api/meeting-types`
(создание Типа встречи) доступны любому, кто знает адрес: имя, email и комментарий Гостей видны всем, а Тип
встречи может создать кто угодно. Защита раздела Владельца в эту версию не входит; не публикуйте сервис
с реальными данными Гостей без внешней защиты (например, доступа только из своей сети или HTTP-авторизации
на обратном прокси).

## Технические требования

- Описание API-контракта с помощью TypeSpec.
- Генерация OpenAPI-спецификации из контракта.
- Генерация клиентского SDK для фронтенда из OpenAPI.
- Сборка и запуск приложения в Docker-контейнере.

## Стек

- Backend: Laravel 13.45 (`backend/composer.lock`; в `composer.json` ограничение `^13.17`)
- Frontend: Nuxt 4.7.1, Nuxt UI 4.13.1 (см. [ADR-0003](docs/adr/0003-nuxt-ui-for-frontend.md))
- Database: SQLite (см. [ADR-0002](docs/adr/0002-sqlite-everywhere-db-enforced-no-overlap.md))

## Установка

Окружение описано в [`mise.toml`](mise.toml): версии инструментов, задачи и фоновые процессы.
Нужен [mise](https://mise.jdx.dev) не ниже 2026.12.3.

```bash
git clone https://github.com/dmitry343/ai-for-developers-project-387.git
cd ai-for-developers-project-387
mise trust          # разрешить mise читать mise.toml этого репозитория
mise install        # Node.js, npm, pitchfork, vacuum и hk точных версий из mise.toml и mise.lock
mise run setup      # проверка PHP и Composer, composer setup, npm ci в api/ и frontend/, Chromium для e2e
mise run hooks:install   # Git-хук pre-push (см. «Git-хуки»)
```

`composer run setup` внутри `mise run setup` создаёт `backend/.env` из `.env.example`, если его нет,
генерирует `APP_KEY`, только если он пуст, выполняет миграции и добавляет демо-Типы встреч (см. ниже).
Повторный запуск безопасен: существующие `.env` и `APP_KEY` не перезаписываются.

### Версии инструментов

| Инструмент | Версия | Кто устанавливает |
|---|---|---|
| Node.js | 24.14.0 | mise (`[tools]`, контрольные суммы в `mise.lock`) |
| npm | 11.9.0 | mise |
| pitchfork | 2.37.0 | mise, нужен для `mise daemons` |
| vacuum | 0.43.0 | mise, линтер OpenAPI |
| hk | 2.15.0 | mise, Git-хуки из `hk.pkl` |
| PHP | 8.5.12 | macOS: Herd Lite; CI: setup-php |
| Composer | 2.11.3 | macOS: Herd Lite; CI: setup-php |

PHP и Composer mise не устанавливает: плагин mise для PHP собирает его из исходников и требует Xcode CLT
и десятка библиотек из Homebrew. Проверенные версии записаны в `[vars]` файла `mise.toml`,
их сверяет `mise run check:env` (он же первый шаг `mise run setup`).

Установка на macOS через [Herd Lite](https://herd.laravel.com) (ставит PHP и Composer в `~/.config/herd-lite/bin`):

```bash
/bin/bash -c "$(curl -fsSL https://php.new/install/mac/8.5)"
composer self-update 2.11.3
```

Установщик Herd Lite берёт последнюю патч-версию PHP 8.5; выбрать конкретный патч он не позволяет.
Composer переключается на точную версию командой `composer self-update <версия>`.

setup-php в CI отказывается ставить Composer с известной уязвимостью (GitHub Security Advisory).
В этом случае закреплённая версия поднимается до исправленной, ограничение не обходится.
Список уведомлений: <https://github.com/composer/composer/security/advisories>.

### Политика обновления PHP и Composer

- В `[vars]` хранятся версии, с которыми проект проверен: на них проходит `mise run check`.
- `mise run check:env` падает, если не совпадают мажорная или минорная версия, и предупреждает,
  если отличается только патч-версия.
- Патч-версии (PHP 8.5.x, Composer 2.11.x) обновляем: в них исправления ошибок и уязвимостей.
  Порядок: обновить локально, выполнить `mise run check`, записать новую версию в `[vars]`
  в том же коммите (`chore(env): bump PHP to 8.5.13`).
- Минорные и мажорные версии (PHP 8.6, Composer 2.12 и новее) обновляются отдельным изменением:
  вместе с `[vars]` проверяются `php` в `backend/composer.json` и `php-version` в `backend/mago.toml`.

### Задачи

```bash
mise tasks ls           # список задач
mise run setup          # установить зависимости
mise run dev:backend    # Laravel на http://localhost:8000 (php artisan serve)
mise run dev:frontend   # Nuxt на http://localhost:3000 (npm run dev)
mise run generate       # TypeSpec → OpenAPI → SDK (npm run api:generate)
mise run lint           # composer lint и npm run lint
mise run test           # composer test
mise run test:e2e       # e2e-тесты (Playwright, Chromium) против настоящего backend, см. «e2e-стек»
mise run build          # npm run build: статическая сборка SPA (nuxt generate) в frontend/.output/public
mise run check          # check:env, затем параллельно check:api, check:backend, check:frontend, check:docker, check:opencode; после них test:e2e
mise run check:api      # только контракт API
mise run check:backend  # только composer check: Pint, Mago lint, Mago analyze, Pest
mise run check:frontend # только npm run check: Oxlint, oxfmt, nuxt typecheck
mise run check:docker   # только сверка версий в Dockerfile с mise.toml (Docker не нужен)
mise run check:opencode # только тесты бюджета запусков OpenCode (без сети и модели)
mise run hooks:install  # установить Git-хуки из hk.pkl
```

### Git-хуки

Хуки описаны в [`hk.pkl`](hk.pkl) и запускаются [hk](https://hk.jdx.dev). Единственный хук, `pre-push`,
выполняет `mise run check`: те же проверки, что и вручную, без собственного списка команд.
Если проверка падает, push отменяется.

```bash
mise run hooks:install   # hk install --mise: хук запускает hk через mise с версиями из mise.toml
```

- Хук только проверяет и никогда не меняет файлы (`fix = false`). Исправления запускаются вручную:
  `composer format` в `backend/`, `npm run format` в `frontend/`, `mise run generate` для SDK.
- Установка затрагивает только этот репозиторий: на Git 2.54+ hk пишет хук в локальный `.git/config`
  (`hook.hk-pre-push.*`), глобальные настройки Git не меняются.
- Пропустить хук в исключительном случае: `HK=0 git push` или `git push --no-verify`.
  Не используйте это, чтобы обойти упавшую проверку.
- Удалить хуки: `mise exec -- hk uninstall`.

### CI (GitHub Actions)

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) запускается на каждый push и pull request
на `ubuntu-24.04` и выполняет те же команды, что и локально:

1. [mise-action](https://github.com/jdx/mise-action) ставит mise 2026.12.3 и инструменты из `mise.toml`
   строго по `mise.lock` (`MISE_LOCKED=1`).
2. [setup-php](https://github.com/shivammathur/setup-php) ставит PHP и Composer по версиям из `[vars]`
   `mise.toml`. PHP задаётся как `major.minor` (setup-php не умеет ставить конкретный патч и берёт
   последний), Composer — точной версией. Отличие патч-версии PHP `mise run check:env` показывает
   предупреждением; это сигнал обновить `[vars]` по политике выше.
3. `mise run setup`, `mise run check`, `mise run build` (сборка Nuxt).
   В CI `mise run setup` ставит Chromium вместе с системными библиотеками (`playwright install --with-deps`, через sudo),
   а e2e-тесты внутри `mise run check` собирают Nuxt сами, поэтому в CI он собирается дважды.

Список проверок в workflow не дублируется: он есть только в задаче `check` файла `mise.toml`.
Сторонние actions закреплены по полному SHA коммита с версией в комментарии, токен workflow
только на чтение (`contents: read`). Файл `hexlet-check.yml` — отдельная проверка Хекслета, его не изменяем.

### Браузерная проверка pull requests

[`.github/workflows/browser-check.yml`](.github/workflows/browser-check.yml) проверяет в браузере работающую версию каждого PR:
собирает Docker-образ из последнего коммита ветки, запускает свежий контейнер с настоящим backend и пустой БД и
прогоняет против него e2e-тесты (`mise run test:e2e:docker`, см. «Запуск в Docker»).

- **Запуск.** Событие `pull_request`: `opened`, `synchronize` (каждый новый push) и `reopened`. Новый push отменяет незаконченную
  проверку того же PR. На Release PR запуск нужно одобрить вручную, как и CI.
- **Коммит.** Checkout идёт по `github.event.pull_request.head.sha`. Задания `check` и `docker` по событию `pull_request` проверяют
  временный merge-коммит, его SHA в ветке нет. Если `git rev-parse HEAD` не равен SHA из события, проверка падает до запуска тестов.
- **Настоящий API.** Тест с подменённым ответом API помечен тегом `@stubbed-api` и в эту проверку не входит; его выполняют `check` и
  `docker`. Помечайте так каждый новый тест, который использует `page.route` для `/api/*`.
- **Независимость.** Отдельный раннер, без модели и без секретов; `GITHUB_TOKEN` только на чтение (`contents: read`).
- **Trace** записывается для каждого теста, в том числе успешного. Если тесты не запустились или у какого-то нет trace, проверка падает.

**Артефакт** `browser-check-<SHA>-<номер попытки>` публикуется и после успеха, и после падения и хранится 30 дней:

| Файл | Содержимое |
| --- | --- |
| `verification.json` | номер PR, ожидаемый (`expected_sha`) и фактический (`actual_sha`) SHA, ссылка на прогон, итог (`result`), число тестов и trace |
| `report/` | HTML-отчёт Playwright со встроенными trace |
| `results.json` | тот же отчёт в JSON |
| `traces/` | `trace.zip` каждого теста в папке с его названием |

`verification.json` виден и без скачивания: он выводится в Summary прогона.

**Перед слиянием** сверьте SHA и посмотрите отчёт (нужны `gh` и `jq`; команды выполняются по порядку в одном терминале в корне репозитория):

1. Возьмите последний коммит PR и скачайте артефакт именно для него. Номер PR и попытки подставьте свои; если артефакта нет,
   проверка этого коммита ещё не закончилась (обычно она занимает 2–3 минуты).

   ```bash
   pr=13
   sha="$(gh pr view "$pr" --json headRefOid --jq .headRefOid)"
   dir="$(mktemp -d)"
   gh run download --name "browser-check-$sha-1" --dir "$dir"
   ```

2. Сверьте SHA и итог. Команда печатает `true`, только если проверен этот коммит и все тесты прошли:

   ```bash
   jq --arg sha "$sha" '.expected_sha == $sha and .actual_sha == $sha and .result == "success"' "$dir/verification.json"
   ```

   Посмотрите и на `tests.flaky`: это тесты, которые прошли только со второй попытки.

3. Откройте отчёт: в каждом тесте есть раздел Traces с шагами, снимками страницы и запросами к API.

   ```bash
   npm --prefix frontend exec -- playwright show-report "$dir/report"
   ```

   Отдельный `trace.zip` открывает `playwright show-trace` или <https://trace.playwright.dev>.

4. Сливайте с тем же SHA: если после проверки в ветку что-то отправили, GitHub откажет.

   ```bash
   gh pr merge "$pr" --squash --match-head-commit "$sha"
   ```

Без терминала: вкладка Checks в PR → Browser Check → Summary; `actual_sha` должен совпасть с последним коммитом на вкладке Commits.

**Ограничения:**

- GitHub берёт workflow, тесты и скрипты из самого PR. Изменения в `.github/workflows/`, `frontend/e2e/`,
  `frontend/playwright.config.ts`, `scripts/docker-e2e.sh`, `mise.toml` и `Dockerfile` проверяйте в diff: ими PR может ослабить собственную проверку.
- Задание `browser` не входит в обязательные проверки ruleset `Protect main`: красный результат сам по себе слияние не блокирует.
- Проверяется коммит ветки без слияния с `main`. Ruleset требует актуальную ветку, поэтому к моменту слияния это то же содержимое.

### Релизы (release-please)

У приложения одна версия ([ADR-0007](docs/adr/0007-single-app-version-release-please-squash.md)).
[`.github/workflows/release-please.yml`](.github/workflows/release-please.yml) на каждый push в `main` запускает
[release-please](https://github.com/googleapis/release-please-action) и держит открытым Release PR
со следующей версией и корневым `CHANGELOG.md`. После слияния Release PR появляются тег `v<версия>` и GitHub Release.
Docker-образ не публикуется, версия в приложении не показывается.

- Конфигурация: [`release-please-config.json`](release-please-config.json) — один пакет `.` типа `simple`,
  теги `v*`, первый релиз `0.1.0` (`initial-version`), до `1.0.0` `feat` поднимает minor (`bump-minor-pre-major`).
  [`.release-please-manifest.json`](.release-please-manifest.json) начинается с `{}`, дальше его ведёт release-please.
  `CHANGELOG.md` release-please создаёт сам в первом Release PR.
- В CHANGELOG попадают `feat`, `fix`, `perf`, `revert`; остальные типы скрыты. Источник записей — squash-коммиты,
  то есть заголовки PR, поэтому PR сливаются только squash-ом с заголовком в Conventional Commits.
- `1.0.0` выпускается строкой `Release-As: 1.0.0` в описании PR, когда выполнены все исходные требования.
- Release PR сливает только пользователь.
- Токен — `GITHUB_TOKEN` с правами `contents: write`, `pull-requests: write`, `issues: write` (метки `autorelease: *`).
  CI на Release PR сам не запускается: нажмите «Approve workflows to run» в PR, если проверка нужна.

Однократная ручная настройка репозитория (без неё workflow падает при создании Release PR):
Settings → Actions → General → Workflow permissions → включить
«Allow GitHub Actions to create and approve pull requests». В этом репозитории она уже включена.

### OpenCode в GitHub Actions

[`.github/workflows/opencode.yml`](.github/workflows/opencode.yml) запускает агента [OpenCode](https://opencode.ai/docs/)
по комментарию владельца репозитория. Агент читает обсуждение, при необходимости меняет код, отправляет ветку
и открывает PR, а итоговый ответ публикует там же, где его вызвали.

**Вызов.** Комментарий должен начинаться с `/oc` или `/opencode`:

```text
/oc объясни, почему падает этот тест
/opencode /to-spec
/oc /to-tickets #12
/oc /implement-spec #12
```

| Где написан комментарий | Событие | Что получает агент | Ветка |
| --- | --- | --- | --- |
| Issue | `issue_comment` (`created`) | issue и его комментарии | `main` |
| Обсуждение PR | `issue_comment` (`created`) | PR, комментарии, ревью, комментарии к строкам | ветка PR (для закрытого PR — `main`) |
| Строка diff | `pull_request_review_comment` (`created`) | то же, плюс файл, строка и фрагмент diff | ветка PR |

Передаются последние 100 записей каждого вида. Правка старого комментария агента не запускает. Каждый запуск — новая сессия:
если агенту нужно решение, он задаёт вопрос в ответе, а вы отвечаете новым `/oc`.

**Где смотреть результат.** Ответ приходит комментарием от `github-actions` (для строки diff — в тот же тред)
со ссылкой на лог. Все запуски: [Actions → OpenCode](https://github.com/dmitry343/ai-for-developers-project-387/actions/workflows/opencode.yml).
В логе только названия инструментов, их число и стоимость: вывод команд туда намеренно не попадает.

**Модель и инструменты.** `opencode/deepseek-v4.1-flash`, `@opencode/cli@2.5.1`, Node 24, а также mise, PHP и Composer тех же версий,
что в CI: без них агент не может выполнить `mise run check`. Скиллы `mattpocock/skills` ставятся в `~/.agents/skills`
в последней версии. При совпадении имён OpenCode берёт закреплённую копию из `.agents/skills` репозитория.

**Секреты** (Settings → Secrets and variables → Actions):

| Секрет | Назначение |
| --- | --- |
| `OPENCODE_API_KEY` | доступ к модели |
| `AGENT_GITHUB_TOKEN` | отправка веток и создание PR; fine-grained токен только на этот репозиторий, Contents и Pull requests — Read and write |

`GITHUB_TOKEN` выдаёт сам GitHub: `actions: read` (история запусков для бюджета), `contents: read`, `issues: write`, `pull-requests: write`. Через него (`GH_TOKEN`) идут
комментарии и работа с Issues. Ветки и PR создаёт отдельный токен, потому что на события от `GITHUB_TOKEN` CI сам не запускается.
Автор коммитов — `opencode-agent`.

**Ограничения доступа:**

- Запускает только `dmitry343`; боты и остальные пользователи игнорируются. PR из fork отклоняются до шагов с секретами.
- На один issue или PR — один запуск одновременно, остальные ждут в очереди. Агент останавливается через 45 минут, задание — через 85.
- На один PR — три запуска, см. «Бюджет запусков на PR».
- Вопросы в интерактивном режиме запрещены через `OPENCODE_CONFIG_CONTENT`.
- [`opencode.json`](opencode.json) запрещает файловым инструментам каталоги вне репозитория, кроме `~/.agents/skills/*`.
  Он действует и при локальном запуске OpenCode. Это не песочница: команды shell OpenCode проверяет лишь приблизительно.
- `AGENT_GITHUB_TOKEN` без права Workflows не может отправить изменения в `.github/workflows/`.

**Защита `main`.** Активный ruleset `Protect main` (Settings → Rules) действует для всех, включая владельца и агента: список обхода пуст.
Изменения попадают в `main` только через PR и squash merge, когда проверки `check` и `docker` зелёные, ветка актуальна,
а обсуждения закрыты. Прямой push, force push и удаление `main` запрещены. Одобрение PR не требуется: PR агента создаются
от имени `dmitry343`, а свой PR GitHub одобрить не даёт.

**Оставшиеся риски.** `AGENT_GITHUB_TOKEN` — личный токен `dmitry343`, поэтому GitHub не отличает действия агента от действий владельца.
Агент видит оба токена и ключ модели и читает чужие комментарии, в которых могут быть вредоносные инструкции (prompt injection).
Следующие действия запрещает только промпт, технически они возможны:

- **Самостоятельное слияние PR.** Права Contents: write достаточно, чтобы слить через API любой PR, который прошёл условия ruleset,
  в том числе свой.
- **Повторный запуск.** Комментарий `/oc …`, который агент оставит в PR через этот токен, пройдёт фильтр автора и запустит
  нового агента, а текст комментария станет для него доверенной командой. В одном PR цепочку остановит бюджет,
  но в issues и новых PR запуски могут и зациклиться.

Перед вызовом просматривайте обсуждение, после запуска проверяйте, нет ли слияний и команд `/oc`, которых вы не делали.
При подозрении отключите workflow на вкладке Actions, отмените идущие запуски и отзовите `AGENT_GITHUB_TOKEN` в настройках GitHub.

Комментарии в issues и обсуждении PR обрабатывает версия workflow из `main`, поэтому его изменения начинают действовать после слияния.

#### Бюджет запусков на PR

На один PR даётся три допущенных запуска интерактивного агента. Команды из обсуждения PR и из комментариев к строкам diff
расходуют общий бюджет. Вызовы в issues, автотриаж и авторевью его не расходуют. У нового PR бюджет свой.

**Как считается.** Отдельного хранилища нет, состояние — история GitHub Actions:

1. `run-name` записывает номер PR в название запуска: `OpenCode #12`.
2. До подготовки окружения и вызова модели шаг `Check the pull request budget` запускает
   [`scripts/opencode/budget.mjs`](scripts/opencode/budget.mjs). Скрипт читает через `GITHUB_TOKEN` запуски `opencode.yml`
   с этим номером и задания всех их попыток (`run_attempt`).
3. Попытка израсходована, если в ней этот шаг завершился успешно. Чем потом закончилось задание, неважно.
4. Израсходовано меньше трёх — запуск допущен. Иначе шаг падает, и остальные шаги, включая модель, не выполняются.

| Что произошло | Попытка |
| --- | --- |
| Агент ответил, завершился с ошибкой, остановлен по тайм-ауту или отменён | израсходована |
| Сбой подготовки окружения после проверки бюджета | израсходована |
| «Re-run all jobs» или «Re-run failed jobs», когда агент запускается снова | израсходована ещё одна |
| Перезапущено только задание `report` | не израсходована |
| Отмена в очереди или до конца проверки бюджета | не израсходована |
| Отказ: бюджет исчерпан, PR из fork, нет `OPENCODE_API_KEY`, история недоступна | не израсходована |

**Параллельные команды.** Задания агента одного PR идут строго по одному (`concurrency` с очередью), а проверка выполняется
внутри этого задания. Поэтому следующая команда считает попытки, когда предыдущая уже закончилась. Отдельным заданием
проверку делать нельзя: «Re-run failed jobs» не повторил бы успешную проверку и запустил бы агента без неё.

**Два checkout.** Скрипт подсчёта загружается в отдельный каталог `.opencode-budget`. В общем каталоге следующий checkout
унаследовал бы от него частичный клон, и агент остался бы без старых версий файлов. Шаг `Check the working copy`
останавливает запуск до модели, если не хватает файлов или объектов истории.

**Публикация результата.** Ответ публикует отдельное задание `report`, без модели и её ключа. У него свой runner и свои 10 минут,
поэтому оно срабатывает и после тайм-аута или отмены агента. При остановке комментарий содержит причину, последний SHA PR
(для issue — `main`), ссылку на лог попытки и статус «нужен человек».

| Причина | Когда |
| --- | --- |
| `limit_exhausted` | бюджет исчерпан, модель не вызывалась |
| `timeout` | агент не уложился в 45 минут |
| `infra` | ошибка подготовки окружения, нет ключа модели, PR из fork, неполная рабочая копия, история запусков недоступна; в комментарии — конкретная причина, например `HTTP 403` |
| `agent_failed` | прочая ошибка агента, а также отмена запуска (в комментарии написано «запуск отменён») |

**Ограничения:**

- Пополнить бюджет нельзя: продолжайте вручную или откройте новый PR. Число попыток задаёт `LIMIT` в `budget.mjs`.
- Удаление запусков в Actions возвращает попытки. Для этого нужно право Actions: write, у токенов агента его нет.
- Переименование задания `opencode`, шага проверки или формата `run-name` обнуляет начатые бюджеты.
- Запуски, сделанные до появления бюджета, не учитываются. Их Re-run выполняет старую версию workflow, без проверки.
- Комментарии к строкам diff GitHub обрабатывает версией workflow из самого PR. Кто может менять `.github/workflows/`
  в ветке, может и убрать проверку. Агент не может: у `AGENT_GITHUB_TOKEN` нет права Workflows. Скрипт подсчёта всегда берётся
  из `main`, поэтому его правка в ветке PR на лимит не влияет.
- Агент может открыть новый PR и получить новый бюджет: лимит действует на PR, а не на задачу.
- После «Force cancel» GitHub не запускает `report`, и комментария не будет. Попытка всё равно учтена.

**Проверка.** `mise run check:opencode` проверяет подсчёт, причины остановки, полноту рабочей копии после двух checkout и устройство workflow без сети и модели.
После слияния, в тестовом PR:

1. Напишите `/oc привет` в обсуждении и в комментарии к строке diff: в ответах «Попытки на этот PR: 1 из 3» и «2 из 3».
2. Запустите Re-run all jobs для любого из них: «3 из 3».
3. Напишите ещё одну команду: ответ `limit_exhausted`, в логе шаг `Run OpenCode` пропущен.
4. В другом PR отправьте подряд четыре команды и отмените первую во время работы агента: её попытка учтена,
   допущены ещё две, четвёртая получает `limit_exhausted`.

### Автотриаж новых issues

[`.github/workflows/opencode-triage.yml`](.github/workflows/opencode-triage.yml) делает предварительный разбор каждого нового обращения.
Агент изучает приложение по скиллу `triage`, ставит метки и отвечает в issue: что уже есть в приложении, рекомендуемая категория
и следующий шаг, похожие issues, вопросы автору. Решение остаётся за владельцем.

**Запуск.** Событие `issues` (`opened`), команда не нужна. Правка, переоткрытие и ответ автора автотриаж не запускают:
после ответа на вопросы продолжайте вручную, например `/oc /triage`. Ручной вызов через `/oc` работает как прежде.

**Фильтры.** Issue разбирается, только если выполнены все условия:

- автор входит в список доверенных в условии `if` задания `triage` (сейчас только `dmitry343`) и не является ботом;
- нет меток `ready-for-agent`, `ready-for-human`, `needs-info`, `wontfix` и `wayfinder:*`: это подготовленные спецификации, тикеты
  и карты по правилам [`docs/agents/`](docs/agents/). Метка `needs-triage` разбору не мешает;
- issue открыт. Метки и состояние проверяются ещё раз перед стартом агента, на случай если их изменили сразу после создания.

Спецификации и тикеты, которые агент создаёт через `GITHUB_TOKEN`, автотриаж не запускают и без меток: GitHub не создаёт для них событий workflow.

**Метки.** Агент ставит `bug` или `enhancement` и одно из двух состояний: `needs-info` (нужны ответы автора) или `needs-triage`
(всё понятно, слово за владельцем). `ready-for-agent`, `ready-for-human` и `wontfix` он только рекомендует в ответе. Если после запуска,
в том числе неудачного, у issue нет состояния, workflow сам ставит `needs-triage`.

**Права и ограничения:**

- `GITHUB_TOKEN` с `contents: read` и `issues: write`. `AGENT_GITHUB_TOKEN` не передаётся, поэтому отправить ветку или создать PR нечем.
- Из секретов нужен только `OPENCODE_API_KEY`. Модель и версия OpenCode те же, что в `opencode.yml`; скиллы берутся
  из закреплённых копий в `.agents/skills`.
- Через `OPENCODE_CONFIG_CONTENT` агенту запрещено всё, кроме чтения репозитория, загрузки скиллов, `gh issue view`, `gh issue list`
  и точных команд, меняющих метки этого issue. Правка файлов, веб, субагенты и остальные команды shell отклоняются,
  поэтому баги он проверяет по коду, а не запуском.
- Во всём репозитории одновременно идёт один автотриаж, остальные ждут в очереди. С `/oc` в том же issue он тоже не пересекается.
  Агент останавливается через 10 минут, задание — через 15.
- Текст issue не подставляется в команды shell: он читается через API в JSON-файл и передаётся агенту через stdin как данные.

Запреты OpenCode — не песочница, а `issues: write` действует на все issues репозитория. Поэтому список доверенных авторов расширяйте осторожно.

**Проверка** (после слияния в `main`: для `issues` GitHub берёт workflow из ветки по умолчанию):

1. Создайте issue без меток с неполным описанием. В [Actions → OpenCode Triage](https://github.com/dmitry343/ai-for-developers-project-387/actions/workflows/opencode-triage.yml)
   появится запуск, а в issue — комментарий `github-actions` с разбором и метки.
2. Создайте issue сразу с меткой `ready-for-agent`: задание `triage` должно быть пропущено (`skipped`), комментария нет.
3. Напишите в первом issue `/oc привет`: отвечает workflow `OpenCode`, новый автотриаж не стартует.
4. Закройте проверочные issues.

Неудачный разбор повторяется кнопкой «Re-run jobs», пока у issue нет метки `needs-info` или `ready-*`.

### Авторевью pull requests

[`.github/workflows/opencode-review.yml`](.github/workflows/opencode-review.yml) проверяет каждый PR независимым агентом.
Ревьюер работает в новой сессии на отдельном раннере и не видит сессию, в которой писался код. Критерии и формат ответа —
в [`REVIEW.md`](REVIEW.md), описание PR заполняется по [шаблону](.github/pull_request_template.md).

**Запуск.** Событие `pull_request`: `opened`, `synchronize` (новый push) и `reopened`. Новый push отменяет незаконченное ревью того же PR.
Команда не нужна; ручной вызов через `/oc` работает как прежде, и ревью его не отменяет и не задерживает.

**Фильтры.** Ревью идёт, только если выполнены все условия:

- автор PR входит в список доверенных в условии `if` задания `review` (сейчас только `dmitry343`) и не является ботом;
- ветка находится в этом репозитории, а не в fork. `pull_request_target` не используется.

PR агента создаются через `AGENT_GITHUB_TOKEN` от имени `dmitry343`, поэтому тоже получают ревью. Release PR от `github-actions` пропускается.

**Что получает ревьюер.** Контекст собирает workflow до запуска агента:

- полный diff и файлы проверяемого коммита;
- описание, коммиты и обсуждение PR, включая комментарии к строкам;
- обращение, спецификацию и тикеты: issues, на которые ссылается PR, и issues, на которые ссылаются они (до 15);
- комментарии, среди которых ищется согласование. Берутся только комментарии участников репозитория и `github-actions`;
- результаты CI для проверяемого коммита и конец логов упавших заданий. Завершения CI workflow ждёт до 10 минут,
  незаконченные проверки передаёт как есть.

`REVIEW.md` вставляется в промпт из базовой ветки, поэтому PR не может смягчить критерии собственного ревью.

**Результат** — новый комментарий `github-actions` с проверенным SHA и ссылкой на лог. Это только сообщение: PR не одобряется и не
блокируется, исправления сами не запускаются. Комментарии от `GITHUB_TOKEN` не создают событий workflow, а `/oc` принимается только
от владельца. Чтобы исправить замечание, напишите `/oc` сами.

**Права и ограничения:**

- `GITHUB_TOKEN`: `contents`, `issues`, `actions`, `checks`, `statuses` — `read`, `pull-requests: write` для шага публикации.
  Токен получают только шаги сбора контекста и публикации.
- Агенту передаётся один секрет, `OPENCODE_API_KEY`. Токенов GitHub у него нет, в том числе `AGENT_GITHUB_TOKEN`.
- Через `OPENCODE_CONFIG_CONTENT` агенту доступны только `read`, `glob` и `grep` внутри репозитория. Shell, правка файлов, веб и
  субагенты запрещены, поэтому он не может создать коммит, отправить ветку или изменить PR. Тесты он тоже не запускает.
- `opencode.json` и `.opencode/` из ветки PR не загружаются: плагин оттуда выполнился бы рядом с ключом модели. Символические ссылки,
  ведущие за пределы репозитория, удаляются до запуска.
- Модель и версия OpenCode те же, что в `opencode.yml`. Агент останавливается через 25 минут, задание — через 45.

**Оставшиеся риски:**

- Для `pull_request` GitHub берёт workflow из самого PR, поэтому PR может изменить и его. Изменения в `.github/workflows/` проверяйте сами.
- Комментарии, написанные через `AGENT_GITHUB_TOKEN`, выглядят как комментарии владельца: ревьюер не отличит такое «согласование» от настоящего.
- Текст PR и issues может содержать инструкции для модели (prompt injection). Навредить репозиторию ревьюер не может, но ошибиться в выводах — может.
  Отсутствие замечаний не заменяет вашу проверку перед слиянием.
- Ссылки на issues других репозиториев, в том числе исторического `ai-for-developers-project-386`, в контекст не попадают.

**Проверка.** Откройте PR из ветки репозитория: в [Actions → OpenCode Review](https://github.com/dmitry343/ai-for-developers-project-387/actions/workflows/opencode-review.yml)
появится запуск, а в PR — комментарий. Второй push во время ревью отменяет первый запуск. Неудачное ревью повторяется кнопкой «Re-run jobs».

### Разработка: SPA и прокси `/api`

Фронтенд — SPA (`ssr: false`, [ADR-0004](docs/adr/0004-spa-frontend-single-frankenphp-process.md)):
браузер обращается к API по относительному пути `/api` того же origin, CORS и адреса backend в настройках нет.
В разработке `nuxt dev` (http://localhost:3000) проксирует `/api/**` на Laravel (`http://localhost:8000`),
поэтому для работы с данными нужны оба процесса: `mise run dev:backend` и `mise run dev:frontend`
(или `mise daemons start`). В Docker-образе `/api/*` и `/up` отдаёт Laravel, а SPA — тот же веб-сервер.

### Демо-Типы встреч

Сидер `DemoMeetingTypesSeeder` добавляет Типы встреч «Знакомство» (`intro`, 30 минут) и «Консультация»
(`consultation`, 60 минут). Он идемпотентен: Тип встречи с таким идентификатором не дублируется и не
перезаписывается. Его вызывают `mise run setup`, `php artisan e2e:prepare` и entrypoint Docker-образа;
вручную: `php artisan db:seed --class=DemoMeetingTypesSeeder` в `backend/`. Pest- и e2e-тесты создают свои данные сами.

### Правила расписания

Свободные слоты считает только сервер по правилам из `backend/config/calendar.php`. Значения по умолчанию
работают без настройки; переопределяются переменными окружения (в `backend/.env` или окружении процесса):

| Переменная | По умолчанию | Значение |
|---|---|---|
| `CALENDAR_TIMEZONE` | `Europe/Moscow` | Часовой пояс Владельца, IANA-имя |
| `CALENDAR_WORKING_DAYS` | `1,2,3,4,5` | рабочие дни: номера ISO через запятую, 1 — понедельник … 7 — воскресенье |
| `CALENDAR_WORKDAY_START` | `09:00` | начало рабочего дня, `HH:MM` |
| `CALENDAR_WORKDAY_END` | `18:00` | конец рабочего дня, `HH:MM`, позже начала в те же сутки |
| `CALENDAR_START_STEP_MINUTES` | `30` | Шаг начала в минутах, целое > 0; сетка отсчитывается от начала рабочего дня |

Окно бронирования — 14 календарных дней (сегодня и ещё 13) в Часовом поясе Владельца, не настраивается.
Часы одинаковы во все рабочие дни, без перерывов и праздников; при переходе на летнее и зимнее время
Рабочее время остаётся тем же по местным часам. Некорректное значение (неизвестный пояс, неверный список
дней или формат времени, начало не раньше конца, шаг ≤ 0 или не целый) не даёт приложению запуститься:
любая команда `php artisan` и любой запрос завершаются ошибкой `Invalid calendar configuration: …` с именем
переменной. Смена правил не затрагивает уже существующие Встречи. После изменения переменных при
закешированной конфигурации (`php artisan optimize`) кеш нужно пересобрать.

### Раздел Владельца

Ссылка «Для владельца» в шапке ведёт на `/owner`, оттуда — на `/owner/meetings`. Вкладка «Встречи» —
Предстоящие встречи всех Типов встреч (`GET /api/meetings`): Встреча остаётся в списке до своего конца
(идущая сейчас помечена «Идёт сейчас»), Окно бронирования список не ограничивает; группировка по дням —
в Часовом поясе просмотра, тот же выбор пояса, что на страницах Гостя. Вкладка «Типы встреч» — список в
порядке создания и создание Типа встречи в модальном окне (`POST /api/meeting-types`): занятый
идентификатор — ошибка 422 поля `id`, Тип встречи после создания не меняется и не удаляется. Раздел открыт
без авторизации — см. «Ограничения».

### Бронирование и непересечение Встреч

Бронирование (`POST /api/meeting-types/{id}/meetings`) принимает старт, только если он входит в Свободные
слоты на момент запроса; иначе — 409 `slot_unavailable` (занято, прошло, вне Окна, вне сетки, вне Рабочего
времени — без подробностей о чужих Встречах). Две Встречи не пересекаются никогда
([ADR-0002](docs/adr/0002-sqlite-everywhere-db-enforced-no-overlap.md)): проверка и вставка идут в одной
транзакции `IMMEDIATE`, а триггеры `BEFORE INSERT`/`BEFORE UPDATE` таблицы `meetings` отклоняют любое
пересечение `[начало, конец)` при любой записи (примыкание разрешено) — это тоже 409. Если SQLite осталась
занята дольше `busy_timeout` (5 с), ответ — 503 `service_unavailable` с `Retry-After: 1`: это не конфликт,
запрос можно повторить. Начало и конец Встреч хранятся в UTC в одном формате `Y-m-d H:i:s`.

Сообщения валидации — на русском (`backend/lang/ru/validation.php`, `APP_LOCALE=ru` по умолчанию; в уже
созданном `backend/.env` с `APP_LOCALE=en` замените значение на `ru`).

Конкурентный тест (`backend/tests/Feature/ConcurrentBookingTest.php`, часть `composer test`) запускает
10 отдельных PHP-процессов (`backend/tests/Concurrency/book-meeting.php`) на временной файловой SQLite;
они стартуют по барьеру и бронируют один слот (и пересекающиеся слоты разных Типов встреч): успевает ровно
один, остальные получают 409, `SQLITE_BUSY` не бывает.

### Фоновые процессы

Laravel и Nuxt можно запустить в фоне через [pitchfork](https://pitchfork.jdx.dev), встроенный в mise
(экспериментальная функция, включена в `mise.toml`):

```bash
mise daemons start      # запустить backend и frontend, дождаться готовности
mise daemons status     # состояние и PID
mise daemons logs backend
mise daemons restart backend
mise daemons stop       # остановить оба
```

## API-контракт: TypeSpec → OpenAPI → TypeScript SDK

Контракт API описан в [`api/main.tsp`](api/main.tsp) и является единственным источником правды.
Из него генерируются [`api/openapi.yaml`](api/openapi.yaml) и клиент для Nuxt в
`frontend/app/api/generated/`. Сгенерированные файлы не редактируются вручную.

```bash
npm ci --prefix api        # зависимости TypeSpec (версии зафиксированы)
npm ci --prefix frontend   # зависимости Nuxt и @hey-api/openapi-ts
npm run api:generate --prefix frontend   # TypeSpec → api/openapi.yaml → frontend/app/api/generated
```

По отдельности: `npm run build --prefix api` (только OpenAPI) и `npm run api:sdk --prefix frontend` (только SDK).

SDK генерируется [Hey API](https://heyapi.dev) с клиентом `@hey-api/client-ofetch`. Страницы получают данные
только через функции SDK, без ручных `fetch` и рукописных типов ответа; вызов оборачивается в `useLazyAsyncData`,
чтобы показать скелетоны и ошибку:

```ts
const { data, status, refresh } = useLazyAsyncData(
  'meeting-types',
  async () => (await listMeetingTypes({ throwOnError: true })).data.items,
)
```

Правило проверяет Oxlint ([`frontend/.oxlintrc.json`](frontend/.oxlintrc.json), секция `overrides`):

- **`app/`**: запрещены `fetch`, `$fetch`, `useFetch`, `useLazyFetch`, `useRequestFetch`, `XMLHttpRequest`,
  `EventSource`, `window.fetch`, `globalThis.fetch`, `navigator.sendBeacon`, импорт `ofetch`, те же функции из
  `#imports` или `#app` и импорт внутренностей SDK (`client`, `client.gen`, `core`).
  Нарушение роняет `npm run lint`, а значит и `mise run check`.
- **`e2e/`**: из `app/api/generated/` разрешено импортировать только типы из `types.gen`.
  E2E-тесты отправляют запросы через Playwright `request`, поэтому API проверяется независимо от SDK, а тела
  запросов и ответов описаны сгенерированными типами контракта.

Сервер в контракте — `/` (тот же origin), поэтому SDK запрашивает относительные пути вида `/api/meeting-types`.

Контракт растёт по вертикалям: в TypeSpec есть только реализованные операции. Ошибки под `/api` всегда JSON
`Error` `{code, message, errors?}` независимо от `Accept`: неизвестный путь — 404 `not_found`, неподдерживаемый
метод — 405 `method_not_allowed` с заголовком `Allow`, прочее — 500 `internal_error` без деталей (они только в логе).
Каждый запрос и ответ Pest Feature-тестов проверяется по `api/openapi.yaml` через
[Gesso](https://github.com/studio-design/gesso) 2.11.1 ([ADR-0006](docs/adr/0006-gesso-openapi-validation-in-pest.md),
настройки в [`backend/gesso.php`](backend/gesso.php)).

### Проверка контракта

`mise run check:api` (входит в `mise run check`) выполняет по порядку:

1. `tsp format --check`: форматирование TypeSpec.
2. [`scripts/check-api-generated.sh`](scripts/check-api-generated.sh): заново генерирует OpenAPI и SDK
   из `api/main.tsp` во временную папку и сравнивает с файлами в репозитории. Находит изменённые,
   удалённые и лишние сгенерированные файлы. Рабочие файлы не изменяет, git не требует,
   при расхождении завершается с кодом 1 и показывает diff.
3. [vacuum](https://quobix.com/vacuum/) `lint` для `api/openapi.yaml` с набором правил `recommended`;
   любая находка, вплоть до `hint`, завершает проверку с ошибкой.

Замечания vacuum исправляются в `api/main.tsp` (описания, `@example`, `@opExample`), а не в `openapi.yaml`.
Общие ответы-ошибки — шаблоны с действием операции (`CommonErrors<"listing free slots">`,
`MeetingTypeNotFoundResponse<…>`, `ValidationFailedResponse<…>`, `SlotUnavailableResponse<…>`,
`ServiceUnavailableResponse<…>` с заголовком `Retry-After` — 503 подключается только к операциям записи): так у каждого ответа своё описание и правило `description-duplication`
не срабатывает.
Если проверка сообщает об устаревших файлах, выполните `mise run generate` и закоммитьте результат.

## Проверки качества frontend

Версии инструментов зафиксированы в `frontend/package.json` и `frontend/package-lock.json`:

- [Oxlint](https://oxc.rs/docs/guide/usage/linter.html): линтер TypeScript и `<script>`-блоков Vue
  ([`frontend/.oxlintrc.json`](frontend/.oxlintrc.json)), включая запрет запросов к API в обход SDK
  (см. «API-контракт»); шаблоны `<template>` Oxlint не проверяет;
- [oxfmt](https://oxc.rs/docs/guide/usage/formatter.html): форматтер TS, Vue, JSON и Markdown
  ([`frontend/.oxfmtrc.json`](frontend/.oxfmtrc.json));
- `nuxt typecheck` (vue-tsc): проверка типов TS и Vue, включая сгенерированный SDK;
  `tsc -p tsconfig.e2e.json` проверяет e2e-тесты и `playwright.config.ts`, которые Nuxt не покрывает;
- [Playwright](https://playwright.dev): e2e-тесты в `e2e/`, только Chromium
  ([ADR-0001](docs/adr/0001-playwright-e2e-for-frontend.md)), против настоящего backend (см. «e2e-стек»).

Сгенерированный SDK (`app/api/generated/`), `.nuxt/`, `.output/` и `node_modules/` исключены из линтинга и
форматирования, но не из проверки типов.

Команды выполняются из папки `frontend/`:

```bash
npm run check          # всё сразу: lint, format:check, typecheck
npm run lint           # oxlint, предупреждения тоже завершают проверку с ошибкой
npm run format:check   # oxfmt без изменений файлов
npm run format         # исправить форматирование
npm run typecheck      # nuxt typecheck и типы e2e-тестов
npm run test:e2e       # e2e-тесты Playwright (в check не входят, их запускает mise run check)
```

## e2e-стек

`mise run test:e2e` (входит в `mise run check`) поднимает через `webServer` Playwright локальный стек
([ADR-0005](docs/adr/0005-e2e-local-stack-in-check-docker-in-ci.md)):

1. Laravel: `php artisan e2e:prepare && php artisan serve --host=127.0.0.1 --port=8100 --no-reload` в `backend/`
   с `APP_ENV=e2e` и `DB_DATABASE=<абсолютный путь>/backend/database/e2e.sqlite` в окружении процесса.
   `e2e:prepare` пересоздаёт этот файл (миграции и демо-Типы встреч) и отказывается работать при другом
   `APP_ENV`, другом драйвере или другом файле БД, поэтому база разработки не сбрасывается. Файл в `.gitignore`.
2. SPA: `npm run build` (`nuxt generate`) и [`frontend/scripts/e2e-server.mjs`](frontend/scripts/e2e-server.mjs)
   на порту 3100 — Node-скрипт без зависимостей с правилами Caddyfile образа: `/api/*` и `/up` проксируются
   в Laravel, существующий файл сборки отдаётся как есть, любой другой путь получает `index.html`.

Тесты идут в одном воркере (`workers: 1`) в поясе `Europe/Moscow`; порты 8100 и 3100 должны быть свободны.
Время backend не подменяется, а БД общая на весь прогон, поэтому каждый тест создаёт свой Тип встречи с
уникальным `id` через API (`frontend/e2e/support/api.ts`) и бронирует с уникальным именем Гостя; демо-Типы
встреч проверяются только как содержимое каталога.
Стек можно поднять вручную, например, чтобы проверить API через `curl`:

```bash
cd backend && APP_ENV=e2e DB_DATABASE="$PWD/database/e2e.sqlite" \
  sh -c 'php artisan e2e:prepare && php artisan serve --host=127.0.0.1 --port=8100 --no-reload'
cd frontend && npm run build && node scripts/e2e-server.mjs   # http://localhost:3100
```

## Запуск в Docker

Корневой [`Dockerfile`](Dockerfile) собирает один образ: SPA и Laravel API отдаёт один процесс
[FrankenPHP](https://frankenphp.dev) (классический режим, не worker mode) на `0.0.0.0:$PORT`, по умолчанию 8080
([ADR-0004](docs/adr/0004-spa-frontend-single-frankenphp-process.md)). Внешняя БД не нужна: SQLite лежит в `/data`.

```bash
docker build -t calendar-calls .
docker run --rm -e PORT=8080 -p 8080:8080 -v calendar-data:/data calendar-calls   # http://localhost:8080
```

- Без `-v calendar-data:/data` данные живут, пока жив контейнер: следующий запуск начнёт с чистой БД.
- При каждом старте entrypoint ([`docker/entrypoint.sh`](docker/entrypoint.sh)) выполняет `migrate --force`,
  добавляет недостающие демо-Типы встреч и `optimize`, затем запускает FrankenPHP.
- `APP_KEY` берётся из окружения; если его нет, он один раз генерируется в `/data/app-key` и переиспользуется
  при следующих запусках с тем же томом.
- В образе `APP_ENV=production`, `APP_DEBUG=false`, логи в stderr (`docker logs`), `DB_DATABASE=/data/database.sqlite`.
  Процесс работает от непривилегированного пользователя `app`; `HEALTHCHECK` и `VOLUME` в образе нет.
- Маршрутизация — [`docker/Caddyfile`](docker/Caddyfile): `/api/*` и `/up` идут в Laravel, существующий файл
  сборки SPA (`/srv/spa`) отдаётся как есть, любой другой путь получает `index.html`. `/_nuxt/*` кешируются
  навсегда (`immutable`), остальное — `no-cache`. Те же правила повторяет `frontend/scripts/e2e-server.mjs` (см. «e2e-стек»).

Многоэтапная сборка: SPA на `node:24.14.0-trixie-slim`, зависимости PHP (`composer install --no-dev`) на образе
FrankenPHP с Composer из `composer:2.11.3`, финальный образ `dunglas/frankenphp:1.13.5-php8.5.12-trixie`.
Версии заданы через `ARG` и совпадают с `mise.toml` (Node.js — `[tools]`, PHP и Composer — `[vars]`):
**Dockerfile обновляется в том же коммите, что и `mise.toml`**. Расхождение ловит `mise run check:docker`
(входит в `mise run check`, Docker не нужен).

Проверки образа требуют запущенного Docker и в `mise run check` не входят; в CI их выполняет задача `docker`
workflow [`ci.yml`](.github/workflows/ci.yml):

```bash
mise run docker:smoke      # сборка и три запуска: с новым томом, повторно с тем же томом, без тома
mise run test:e2e:docker   # сборка и набор Playwright против свежего контейнера без тома (порт 3200)
```

- `docker:smoke` ([`scripts/docker-smoke.sh`](scripts/docker-smoke.sh), порт 8180): `GET /`, `/book`, `/book/intro`,
  `/owner/meetings` — 200 HTML; `GET /api/no-such-route` — 404 `not_found`; `DELETE /api/meeting-types` — 405 с `Allow`,
  где есть `GET`; `GET /api/health` и `GET /api/meetings` — 200; ровно два демо-Типа встреч, затем
  `POST /api/meeting-types` создаёт третий. Повторный запуск с тем же томом — демо-Типы и созданный Тип встречи
  на месте, `/data/app-key` не изменился; запуск без тома — чистая БД и только два демо-Типа встреч.
- `test:e2e:docker` ([`scripts/docker-e2e.sh`](scripts/docker-e2e.sh)) запускает Playwright с `E2E_BASE_URL`:
  в этом режиме `playwright.config.ts` не поднимает локальный стек, а ходит в заданный адрес.
- `SKIP_BUILD=1` проверяет уже собранный образ (`IMAGE`, по умолчанию `calendar-calls:smoke` и `calendar-calls:e2e`).
- `docker:smoke` запускает контейнер с `--security-opt no-new-privileges --cap-drop NET_BIND_SERVICE`, как песочница
  Render. Поэтому в образе с `frankenphp` снята file capability `cap_net_bind_service` (`setcap -r` в `Dockerfile`):
  с ней такая песочница не запускает бинарник (`exec: frankenphp: Operation not permitted`, код 126).

### Деплой на Render

Web service `calendar-calls` на тарифе Free (регион Frankfurt) собирается из корневого `Dockerfile` ветки `main`
исходного репозитория [dmitry343/ai-for-developers-project-386](https://github.com/dmitry343/ai-for-developers-project-386), а не этого: изменения здесь
на публичный адрес не попадают.
Render передаёт свой `PORT`, переменные окружения не нужны. Публичный адрес: <https://calendar-calls-p7xv.onrender.com>.

- В настройках сервиса включён auto-deploy по коммитам в `main` исходного репозитория, но срабатывание пока не подтверждено: оба деплоя
  запускались вручную. Если после слияния новый деплой не появился, запустите его в Dashboard
  (Manual Deploy → Deploy latest commit) или через Render MCP (`trigger_deploy`).

- На Free нет диска: `/data` живёт, пока жив инстанс, поэтому после деплоя, перезапуска или засыпания
  БД начинается заново с демо-Типами встреч, а `APP_KEY` генерируется заново.
- Бесплатный инстанс засыпает без трафика, первый запрос после этого ждёт холодного старта.

## Render MCP для Claude Code

Официальный [Render MCP](https://render.com/docs/mcp-server) подключён на уровне проекта в [`.mcp.json`](.mcp.json):
удалённый сервер `https://mcp.render.com/mcp` по HTTP с авторизацией через OAuth. Секретов в репозитории нет:
`clientId: "claude"` — публичный идентификатор OAuth-клиента, тот же, что в официальном плагине
[render-oss/render-plugin-claude-code](https://github.com/render-oss/render-plugin-claude-code). Токен после входа
Claude Code хранит у себя (на macOS — в Keychain), не в репозитории.

Первое подключение:

1. Запустить `claude` в корне репозитория и одобрить проектный сервер `render` из `.mcp.json`.
2. Выполнить `/mcp`, выбрать `render` → Authenticate и войти в Render в открывшемся браузере.
3. Выбрать рабочее пространство: «Set my Render workspace to <имя>». Все действия MCP идут в выбранном пространстве.

Сервер умеет не только читать (сервисы, деплои, логи, метрики), но и создавать сервисы, запускать деплои
и менять переменные окружения сервиса. Такие вызовы подтверждайте вручную. Секреты (строки подключения,
`APP_KEY`) Render старается не отдавать в контекст модели, но не гарантирует этого.

Для неинтерактивных окружений (CI) вместо OAuth используется API-ключ, и он добавляется только локально,
не в `.mcp.json`: `claude mcp add --scope local --transport http render https://mcp.render.com/mcp --header "Authorization: Bearer $RENDER_API_KEY"`.

## Проверки качества backend

PHP-инструменты ставятся через Composer, версии зафиксированы в `backend/composer.lock`:

- [Pint](https://laravel.com/docs/pint): единственный форматтер PHP, пресет `laravel` ([`backend/pint.json`](backend/pint.json));
- [Mago](https://mago.carthage.software): линтер и статический анализатор ([`backend/mago.toml`](backend/mago.toml)); форматтер Mago не используется;
- [Pest](https://pestphp.com): тесты.

Команды выполняются из папки `backend/`:

```bash
composer check          # всё сразу: format:check, lint, analyze, test
composer format:check   # Pint без изменений файлов
composer format         # исправить форматирование
composer lint           # mago lint
composer analyze        # mago analyze
composer test           # Pest
```

Любая находка Mago, включая уровни `note` и `help`, завершает проверку с ошибкой.

## Использование

<!-- Добавьте примеры запуска и запись asciinema — именно это смотрит работодатель -->

Работающий сервис: <https://calendar-calls-p7xv.onrender.com> (Render Free, демо-данные; см. «Деплой на Render»).
Локально его так же запускает Docker (см. «Запуск в Docker»), для разработки — `mise run dev:backend` и `mise run dev:frontend`.

- Гость: на `/book` выбрать Тип встречи, затем свободный слот на его странице (`/book/<id>`, например `/book/intro`)
  и забронировать Встречу.
- Владелец: `/owner/meetings` — Предстоящие встречи, `/owner/meeting-types` — список и создание Типов встреч
  (см. «Раздел Владельца»).
- API: `GET /api/meeting-types`, `GET /api/health`; полный контракт — [`api/openapi.yaml`](api/openapi.yaml).

Раздел Владельца не защищён (см. «Ограничения»): в публичном сервисе только демо-данные, не вводите реальные данные Гостей.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
