<?php

declare(strict_types=1);

use function Pest\Laravel\getJson;

test('health endpoint reports ok as described in the API contract', function () {
    getJson('/api/health')
        ->assertOk()
        ->assertExactJson(['status' => 'ok']);
});
