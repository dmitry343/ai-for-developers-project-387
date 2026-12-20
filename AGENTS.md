# AGENTS.md

## Структура

- `api/` — контракт API на TypeSpec (`main.tsp`), из него генерируется `api/openapi.yaml`.
- `backend/` — Laravel; свои инструкции в `backend/AGENTS.md` (Laravel Boost).
- `frontend/` — Nuxt; SDK генерируется из OpenAPI в `frontend/app/api/generated/`.

## Команды

Установка, запуск, генерация, тесты и проверки: задачи mise, см. раздел «Задачи» в [README.md](README.md).
Основные: `mise run setup`, `mise run dev:backend`, `mise run dev:frontend`, `mise run generate`, `mise run test`, `mise run check`.

## Правила

- После изменений запускай `mise run check`; работа не готова, пока он не проходит.
  Узкие тесты во время работы (см. `backend/AGENTS.md`) его не заменяют.
- `api/openapi.yaml` и `frontend/app/api/generated/` не редактируй вручную: меняй `api/main.tsp` и запускай `mise run generate`.
- Коммиты оформляй по Conventional Commits: `type(scope): описание`, например `feat(api): add booking endpoint`.
  Каждый коммит реализации заканчивается номером её тикета в GitHub Issues: `feat: add meeting booking (#51)`.
- PR сливаются только squash-ом (ADR-0007): squash-коммит получает заголовок PR и описание PR как тело.
  Поэтому заголовок PR оформляй по Conventional Commits, как коммит; `BREAKING CHANGE:` и `Release-As:` пиши в описание PR только намеренно.
- Создавая PR через `gh`, заполни все применимые разделы `.github/pull_request_template.md`: `gh pr create --body` и `--body-file` шаблон не подставляют.
  Обязательны результаты проверок с командами и ссылками на прогоны, проверенный SHA, оценка риска с обоснованием и способ отката с последствиями для данных.
  Неприменимый раздел не удаляй, а напиши в нём почему. После каждого push обновляй проверенный SHA и результаты проверок.
- Разрешено самостоятельно создавать feature-ветки.
- Разрешено создавать коммиты после успешного прохождения `mise run check`.
- Разрешено выполнять push в feature-ветки и создавать Pull Requests.
- Прямой push в `main` запрещён.
- Разрешено самостоятельно создавать и сливать Pull Requests после успешного прохождения CI, если они затрагивают исключительно `GLOSSARY.md` и `docs/adr/` и фиксируют решения, уже согласованные с пользователем.
  После merge переключись на `main`, синхронизируй его с `origin/main` и удали завершённую рабочую ветку (локально и на remote).
- Pull Requests с изменениями кода, конфигурации, инфраструктуры или агентных инструкций (`AGENTS.md`, `docs/agents/`, `.claude/` и т. п.) сливай только с явного разрешения пользователя.
- Release PR от release-please (ADR-0007) сливает только пользователь: не сливай и не одобряй его, не правь его ветку,
  `CHANGELOG.md` и `.release-please-manifest.json` вручную.
- Не изменяй `.github/workflows/hexlet-check.yml`.

## Agent skills

### Issue tracker

Задачи ведутся в GitHub Issues репозитория `dmitry343/ai-for-developers-project-387` (через `gh`). См. `docs/agents/issue-tracker.md`.
Приложение перенесено из `dmitry343/ai-for-developers-project-386`: ссылки вида `dmitry343/ai-for-developers-project-386#25` ведут на исторические тикеты, новые задачи там не создавай.

### Triage labels

Стандартные метки: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. См. `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` и `docs/adr/` в корне репозитория. См. `docs/agents/domain.md`.
