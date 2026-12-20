<?php

declare(strict_types=1);

use App\Models\Meeting;
use App\Models\MeetingType;
use App\Scheduling\ScheduleRules;
use Illuminate\Support\Facades\Schema;

use function Pest\Laravel\getJson;
use function Pest\Laravel\travelTo;

/*
 * Operation `listMeetings` of api/main.tsp: the owner's Предстоящие встречи, every meeting whose end is
 * later than now, of any type, by start, also outside the booking window.
 */

beforeEach(function () {
    MeetingType::factory()->create(['id' => 'intro', 'name' => 'Знакомство', 'duration_minutes' => 30]);
    MeetingType::factory()->create(['id' => 'consultation', 'name' => 'Консультация', 'duration_minutes' => 60]);
    // Monday 10:15 in Moscow.
    travelTo(new DateTimeImmutable('2026-12-07T07:15:00Z'));
});

/**
 * Writes a meeting of [start, end) straight into the table.
 */
function meeting_of(string $meetingTypeId, string $start, string $end, string $guestName = 'Анна Иванова'): Meeting
{
    return Meeting::factory()->between($start, $end)->createOne([
        'meeting_type_id' => $meetingTypeId,
        'guest_name' => $guestName,
    ]);
}

test('without meetings the list is empty and names the owner time zone', function () {
    getJson('/api/meetings')
        ->assertOk()
        ->assertExactJson(['items' => [], 'ownerTimeZone' => 'Europe/Moscow']);
});

test('a meeting is listed with its type, moments in the owner offset and the guest data', function () {
    $meeting = Meeting::factory()->between('2026-12-08T07:00:00Z', '2026-12-08T07:30:00Z')->createOne([
        'meeting_type_id' => 'intro',
        'guest_name' => 'Анна Иванова',
        'guest_email' => 'Anna@Example.com',
        'guest_topic' => 'Запуск проекта',
        'guest_comment' => "Первая строка\nВторая строка",
    ]);

    getJson('/api/meetings')
        ->assertOk()
        ->assertExactJson([
            'items' => [[
                'id' => $meeting->id,
                'meetingType' => ['id' => 'intro', 'name' => 'Знакомство'],
                'start' => '2026-12-08T10:00:00+03:00',
                'end' => '2026-12-08T10:30:00+03:00',
                'guestName' => 'Анна Иванова',
                'guestEmail' => 'Anna@Example.com',
                'guestTopic' => 'Запуск проекта',
                'guestComment' => "Первая строка\nВторая строка",
            ]],
            'ownerTimeZone' => 'Europe/Moscow',
        ]);
});

test('a historical meeting without a topic is listed with guestTopic null', function () {
    $historical = Meeting::factory()->historical()->between('2026-12-08T07:00:00Z', '2026-12-08T07:30:00Z')->createOne([
        'meeting_type_id' => 'intro',
        'guest_topic' => null,
    ]);
    $new = Meeting::factory()->between('2026-12-08T08:00:00Z', '2026-12-08T08:30:00Z')->createOne([
        'meeting_type_id' => 'intro',
        'guest_topic' => 'Запуск проекта',
    ]);

    getJson('/api/meetings')
        ->assertOk()
        ->assertJsonPath('items.0.id', $historical->id)
        ->assertJsonPath('items.0.guestTopic', null)
        ->assertJsonPath('items.1.id', $new->id)
        ->assertJsonPath('items.1.guestTopic', 'Запуск проекта');
});

test('meetings of every type are listed by start, whatever the order of booking', function () {
    meeting_of(meetingTypeId: 'consultation', start: '2026-12-09T14:00:00+03:00', end: '2026-12-09T15:00:00+03:00', guestName: 'Третий');
    meeting_of(meetingTypeId: 'intro', start: '2026-12-08T09:00:00+03:00', end: '2026-12-08T09:30:00+03:00', guestName: 'Первый');
    meeting_of(meetingTypeId: 'consultation', start: '2026-12-08T11:00:00+03:00', end: '2026-12-08T12:00:00+03:00', guestName: 'Второй');

    getJson('/api/meetings')
        ->assertOk()
        ->assertJsonPath('items.*.guestName', ['Первый', 'Второй', 'Третий']);
});

test('a meeting in progress is listed, an ended one is not', function () {
    meeting_of(meetingTypeId: 'intro', start: '2026-12-07T09:00:00+03:00', end: '2026-12-07T09:30:00+03:00', guestName: 'Закончилась');
    meeting_of(meetingTypeId: 'consultation', start: '2026-12-07T10:00:00+03:00', end: '2026-12-07T11:00:00+03:00', guestName: 'Идёт сейчас');
    meeting_of(meetingTypeId: 'intro', start: '2026-12-07T11:00:00+03:00', end: '2026-12-07T11:30:00+03:00', guestName: 'Следующая');

    getJson('/api/meetings')
        ->assertOk()
        ->assertJsonPath('items.*.guestName', ['Идёт сейчас', 'Следующая']);

    // At its very end a meeting is no longer upcoming.
    travelTo(new DateTimeImmutable('2026-12-07T08:00:00Z'));
    getJson('/api/meetings')
        ->assertOk()
        ->assertJsonPath('items.*.guestName', ['Следующая']);
});

test('meetings outside the booking window are listed', function () {
    // The window ends at midnight after Sunday 20 December; this meeting was booked under other rules.
    meeting_of(meetingTypeId: 'consultation', start: '2027-01-15T12:00:00+03:00', end: '2027-01-15T13:00:00+03:00', guestName: 'Далеко впереди');
    // Outside the working hours too.
    meeting_of(meetingTypeId: 'intro', start: '2026-12-12T20:00:00+03:00', end: '2026-12-12T20:30:00+03:00', guestName: 'В выходной вечер');

    getJson('/api/meetings')
        ->assertOk()
        ->assertJsonPath('items.*.guestName', ['В выходной вечер', 'Далеко впереди']);
});

test('moments follow the configured owner time zone', function () {
    config(['calendar.timezone' => 'Asia/Novosibirsk']);
    app()->forgetInstance(ScheduleRules::class);
    meeting_of(meetingTypeId: 'intro', start: '2026-12-08T03:00:00Z', end: '2026-12-08T03:30:00Z');

    getJson('/api/meetings')
        ->assertOk()
        ->assertJsonPath('ownerTimeZone', 'Asia/Novosibirsk')
        ->assertJsonPath('items.0.start', '2026-12-08T10:00:00+07:00')
        ->assertJsonPath('items.0.end', '2026-12-08T10:30:00+07:00');
});

test('a server failure of listing meetings answers 500 internal_error', function () {
    Schema::drop('meetings');

    getJson('/api/meetings')
        ->assertInternalServerError()
        ->assertExactJson(['code' => 'internal_error', 'message' => 'Внутренняя ошибка сервера.']);
});
