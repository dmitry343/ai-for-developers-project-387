<?php

declare(strict_types=1);

use App\Models\MeetingType;
use Database\Seeders\DemoMeetingTypesSeeder;

use function Pest\Laravel\getJson;
use function Pest\Laravel\seed;

test('the demo seeder adds Знакомство and Консультация to an empty catalog', function () {
    seed(DemoMeetingTypesSeeder::class);

    getJson('/api/meeting-types')
        ->assertOk()
        ->assertExactJson(['items' => [
            [
                'id' => 'intro',
                'name' => 'Знакомство',
                'description' => 'Короткий звонок, чтобы познакомиться и обсудить задачу',
                'durationMinutes' => 30,
            ],
            [
                'id' => 'consultation',
                'name' => 'Консультация',
                'description' => 'Подробный разбор вашего вопроса',
                'durationMinutes' => 60,
            ],
        ]]);
});

test('running the demo seeder again adds no duplicates', function () {
    seed(DemoMeetingTypesSeeder::class);
    seed(DemoMeetingTypesSeeder::class);

    getJson('/api/meeting-types')
        ->assertOk()
        ->assertJsonPath('items.*.id', ['intro', 'consultation']);
});

test('the demo seeder never overwrites an existing meeting type with a demo id', function () {
    MeetingType::factory()->create([
        'id' => 'intro',
        'name' => 'Своё знакомство',
        'description' => null,
        'duration_minutes' => 15,
    ]);

    seed(DemoMeetingTypesSeeder::class);

    getJson('/api/meeting-types')
        ->assertOk()
        ->assertJsonPath('items.0', [
            'id' => 'intro',
            'name' => 'Своё знакомство',
            'description' => null,
            'durationMinutes' => 15,
        ])
        ->assertJsonPath('items.*.id', ['intro', 'consultation']);
});
