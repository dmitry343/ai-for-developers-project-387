# Проверка ответов API по OpenAPI 3.1 в Pest: Gesso 2.11.1

Каждый ответ в Pest Feature-тестах автоматически проверяется по `api/openapi.yaml`. Запросы проверяются тоже, кроме намеренно невалидных в тестах на 422. Для этого используем `studio-design/gesso`, версия закреплена точно — 2.11.1. Пакет поддерживает OpenAPI 3.1, схемы проверяет через `opis/json-schema` по draft 2020-12 и даёт Laravel-трейт с автопроверкой, `withoutRequestValidation()` и Pest-expectations. При проверке на нашем контракте он прошёл все случаи: `type: [X, null]`, `const`, числовой `exclusiveMinimum`, ограничения рядом с `$ref`.

## Подробности

- Пакет молодой: создан в 2026-02, звёзд мало, параллельно идёт v3 beta. Поэтому версия закреплена точно, а обновление — осознанное, с повторной проверкой тех же случаев.
- Глобальные ответы под `/api` (неизвестный путь — 404 `not_found`, неподдерживаемый метод — 405 `method_not_allowed`, необработанное исключение — 500) не привязаны к операциям OpenAPI. Их оболочка проверяется отдельно, по общей схеме `Error` из `components`.
- Запасной вариант, если Gesso сломается или заглохнет: свой хелпер на `opis/json-schema` 2020-12 с проверкой по JSON-указателю внутрь документа. Сопоставление пути, метода, кода ответа и content-type тогда придётся писать самим.

## Рассмотренные варианты

- **`league/openapi-psr7-validator`** и пакеты поверх него (`osteel/openapi-httpfoundation-testing`, `kirschbaum-development/laravel-openapi-validator`): OpenAPI 3.1 не поддерживают. `const`, `exclusiveMinimum` и ограничения рядом с `$ref` молча пропускаются, на `type: [array, null]` падает.
- **`hotmeteor/spectator`**: разбирает документ через cebe/php-openapi, рассчитанный на 3.0, и молча теряет ограничения рядом с `$ref`.
- **Свой хелпер на `opis/json-schema`**: движок зрелый, но интеграцию с HTTP-тестами пришлось бы писать и поддерживать самим.
- **`justinrainbow/json-schema`**: не реализует draft 2020-12.

Исследование: «Исследование: валидатор OpenAPI 3.1 для Pest/Laravel» ([dmitry343/ai-for-developers-project-386#41](https://github.com/dmitry343/ai-for-developers-project-386/issues/41)), ветка [`research/openapi-validator`](https://github.com/dmitry343/ai-for-developers-project-386/tree/research/openapi-validator).
