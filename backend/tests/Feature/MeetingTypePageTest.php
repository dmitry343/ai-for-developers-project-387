<?php

declare(strict_types=1);

use App\Models\MeetingType;
use App\Scheduling\ScheduleRules;
use Illuminate\Support\Facades\Schema;

use function Pest\Laravel\getJson;
use function Pest\Laravel\travelTo;

/*
 * The guest page of a meeting type: operations `getMeetingType` and `listSlots` of api/main.tsp.
 * The rules of Свободные слоты themselves are covered by tests/Unit/Scheduling/FreeSlotsTest.php.
 */

beforeEach(function () {
    MeetingType::factory()->create([
        'id' => 'strategy-session',
        'name' => 'Стратегическая сессия',
        'description' => "Первая строка\nВторая строка",
        'duration_minutes' => 30,
    ]);
});

test('a meeting type is returned by its id', function () {
    getJson('/api/meeting-types/strategy-session')
        ->assertOk()
        ->assertExactJson([
            'id' => 'strategy-session',
            'name' => 'Стратегическая сессия',
            'description' => "Первая строка\nВторая строка",
            'durationMinutes' => 30,
        ]);
});

$unknownIds = [
    'unknown' => 'no-such-type',
    'upper case' => 'Strategy-Session',
    'too short' => 'ab',
    'too long' => str_repeat('a', times: 65),
    'not a slug' => 'strategy_session!',
    'encoded space' => 'strategy%20session',
];

test('an unknown or malformed meeting type id answers 404 not_found', function (string $id) {
    getJson("/api/meeting-types/{$id}")
        ->assertNotFound()
        ->assertExactJson(['code' => 'not_found', 'message' => 'Ресурс не найден.']);
})->with($unknownIds);

test('free slots of an unknown or malformed meeting type id answer 404 not_found', function (string $id) {
    getJson("/api/meeting-types/{$id}/slots")
        ->assertNotFound()
        ->assertExactJson(['code' => 'not_found', 'message' => 'Ресурс не найден.']);
})->with($unknownIds);

test('free slots come with the booking window and the owner time zone, with the owner offset', function () {
    // Sunday noon in Moscow: the window runs from Sunday 6 to Saturday 19 December 2026.
    travelTo(new DateTimeImmutable('2026-12-06T09:00:00Z'));

    $response = getJson('/api/meeting-types/strategy-session/slots')->assertOk();

    $response->assertJsonPath('ownerTimeZone', 'Europe/Moscow')
        ->assertJsonPath('bookingWindow', [
            'start' => '2026-12-06T00:00:00+03:00',
            'end' => '2026-12-20T00:00:00+03:00',
        ]);
    /** @var list<string> $slots */
    $slots = $response->json('slots');
    // Ten working days of 18 half-hour starts from 09:00 to 17:30.
    expect($slots)->toHaveCount(180)
        ->and($slots[0])->toBe('2026-12-07T09:00:00+03:00')
        ->and($slots[17])->toBe('2026-12-07T17:30:00+03:00')
        ->and($slots[18])->toBe('2026-12-08T09:00:00+03:00')
        ->and($slots[179])->toBe('2026-12-18T17:30:00+03:00');
});

test('free slots follow the schedule rules of the configuration', function () {
    config(['calendar' => [
        'timezone' => 'Asia/Novosibirsk',
        'working_days' => '6',
        'workday_start' => '10:15',
        'workday_end' => '11:30',
        'start_step_minutes' => '20',
    ]]);
    app()->forgetInstance(ScheduleRules::class);
    travelTo(new DateTimeImmutable('2026-12-06T09:00:00Z'));

    getJson('/api/meeting-types/strategy-session/slots')
        ->assertOk()
        ->assertExactJson([
            'slots' => [
                '2026-12-12T10:15:00+07:00',
                '2026-12-12T10:35:00+07:00',
                '2026-12-12T10:55:00+07:00',
                '2026-12-19T10:15:00+07:00',
                '2026-12-19T10:35:00+07:00',
                '2026-12-19T10:55:00+07:00',
            ],
            'bookingWindow' => [
                'start' => '2026-12-06T00:00:00+07:00',
                'end' => '2026-12-20T00:00:00+07:00',
            ],
            'ownerTimeZone' => 'Asia/Novosibirsk',
        ]);
});

test('a meeting type longer than the workday has an empty list of free slots', function () {
    MeetingType::factory()->create(['id' => 'all-day', 'duration_minutes' => 600]);

    getJson('/api/meeting-types/all-day/slots')
        ->assertOk()
        ->assertJsonPath('slots', []);
});

test('a server failure of the meeting type page operations answers 500 internal_error', function (string $path) {
    Schema::drop('meeting_types');

    getJson($path)
        ->assertInternalServerError()
        ->assertExactJson(['code' => 'internal_error', 'message' => 'Внутренняя ошибка сервера.']);
})->with(['/api/meeting-types/strategy-session', '/api/meeting-types/strategy-session/slots']);
