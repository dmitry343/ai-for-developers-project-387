<?php

declare(strict_types=1);

use App\Models\MeetingType;

use function Pest\Laravel\freezeSecond;
use function Pest\Laravel\getJson;

test('the catalog is empty when there are no meeting types', function () {
    getJson('/api/meeting-types')
        ->assertOk()
        ->assertExactJson(['items' => []]);
});

test('the catalog lists meeting types in creation order, even when created within one second', function () {
    freezeSecond();
    MeetingType::factory()->create(['id' => 'zeta-call', 'name' => 'Зета']);
    MeetingType::factory()->create(['id' => 'alpha-call', 'name' => 'Альфа']);
    MeetingType::factory()->create(['id' => 'mid-call', 'name' => 'Середина']);

    getJson('/api/meeting-types')
        ->assertOk()
        ->assertJsonPath('items.*.id', ['zeta-call', 'alpha-call', 'mid-call']);
});

test('a meeting type is listed with its id, name, description with line breaks and duration', function () {
    MeetingType::factory()->create([
        'id' => 'strategy-session',
        'name' => 'Стратегическая сессия',
        'description' => "Первая строка\nВторая строка",
        'duration_minutes' => 90,
    ]);

    getJson('/api/meeting-types')
        ->assertOk()
        ->assertExactJson(['items' => [[
            'id' => 'strategy-session',
            'name' => 'Стратегическая сессия',
            'description' => "Первая строка\nВторая строка",
            'durationMinutes' => 90,
        ]]]);
});

test('a meeting type without a description is listed with a null description', function () {
    MeetingType::factory()->create(['id' => 'no-description', 'description' => null]);

    getJson('/api/meeting-types')
        ->assertOk()
        ->assertJsonPath('items.0.description', null);
});
