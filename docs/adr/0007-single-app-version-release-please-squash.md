# Одна версия приложения через release-please и squash-слияние

Релизы ведёт release-please в manifest-режиме с одним пакетом `.` типа `simple`: у приложения одна версия, теги вида `v<версия>`, один `CHANGELOG.md` в корне. Вертикальный тикет почти всегда меняет `api/`, `backend/` и `frontend/` сразу, а поставляется один Docker-образ, поэтому отдельные версии частей дали бы три почти одинаковых CHANGELOG и ничего не добавили бы. PR сливаются только squash-ом: release-please читает и коммиты ветки, и заголовок PR из тела merge-коммита, так что при обычном merge каждое изменение попадало бы в CHANGELOG дважды.

## Подробности

- Squash-коммит получает заголовок PR (`PR_TITLE`) и описание PR как тело (`PR_BODY`). Поэтому заголовок PR обязан соответствовать Conventional Commits, а `BREAKING CHANGE:` и `Release-As:` пишутся в описание PR только намеренно.
- Первый релиз — `0.1.0`, его задаёт `"initial-version": "0.1.0"` в `release-please-config.json`; manifest начинается с `{}`. Запись `0.0.0` в manifest не работает: release-please 17.6.0 её игнорирует и выпускает `1.0.0`. До `1.0.0` включён `bump-minor-pre-major`; `1.0.0` выпускается через `Release-As: 1.0.0`, когда выполнены все исходные требования.
- В CHANGELOG видны `feat`, `fix`, `perf`, `revert`. Релиз — это тег и GitHub Release; Docker-образ не публикуется, версия в приложении не показывается.
- Release PR создаётся через `GITHUB_TOKEN`. CI на нём сам не запускается, при необходимости запуск подтверждается вручную. Release PR сливает только пользователь.

## Рассмотренные варианты

- **Компоненты `api`/`backend`/`frontend`** (по отдельности, со связанными версиями или вместе с корнем): компоненты определяются по изменённым файлам, и изменение контракта вместе с SDK попадало бы в несколько CHANGELOG; правки в `.github/`, `docs/`, `scripts/` не попадали бы никуда.
- **Обычный merge-коммит**: дубли в CHANGELOG; `BEGIN_COMMIT_OVERRIDE` с ним не работает.
- **PAT или GitHub App вместо `GITHUB_TOKEN`**: CI на Release PR запускался бы сам, но ценой секретов; Release PR меняет только CHANGELOG и manifest.

Решение: «Настройка release-please» ([dmitry343/ai-for-developers-project-386#25](https://github.com/dmitry343/ai-for-developers-project-386/issues/25)); исследование — [dmitry343/ai-for-developers-project-386#9](https://github.com/dmitry343/ai-for-developers-project-386/issues/9), ветка [`research/release-please`](https://github.com/dmitry343/ai-for-developers-project-386/tree/research/release-please).
