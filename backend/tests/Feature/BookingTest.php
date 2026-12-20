<?php

declare(strict_types=1);

use App\Models\Meeting;
use App\Models\MeetingType;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;
use Opis\JsonSchema\Validator;
use Studio\Gesso\Spec\OpenApiSpecLoader;
use Symfony\Component\HttpFoundation\Response;

use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;
use function Pest\Laravel\travelTo;

/*
 * Бронирование: operation `createMeeting` of api/main.tsp, and the free slots it takes away from
 * `listSlots`. Which starts are free is covered by tests/Unit/Scheduling/FreeSlotsTest.php; here the
 * operation must accept exactly those starts at the moment of the request. Concurrent Бронирования are
 * covered by tests/Feature/ConcurrentBookingTest.php.
 */

beforeEach(function () {
    MeetingType::factory()->create(['id' => 'intro', 'name' => 'Знакомство', 'duration_minutes' => 30]);
    MeetingType::factory()->create(['id' => 'consultation', 'name' => 'Консультация', 'duration_minutes' => 60]);
    // Sunday noon in Moscow: the window runs from Sunday 6 to Saturday 19 December 2026.
    travelTo(new DateTimeImmutable('2026-12-06T09:00:00Z'));
});

/**
 * @param  array<array-key, mixed>  $fields
 * @return TestResponse<Response>
 */
function book(string $meetingTypeId, string $start, array $fields = []): TestResponse
{
    return postJson("/api/meeting-types/{$meetingTypeId}/meetings", [
        'start' => $start,
        'guestName' => 'Анна Иванова',
        'guestEmail' => 'anna@example.com',
        'guestTopic' => 'Запуск проекта',
        ...$fields,
    ]);
}

/**
 * @return list<string>
 */
function free_slots_of(string $meetingTypeId): array
{
    /** @var list<string> */
    return getJson("/api/meeting-types/{$meetingTypeId}/slots")->assertOk()->json('slots');
}

const SLOT_UNAVAILABLE = ['code' => 'slot_unavailable', 'message' => 'Это время уже недоступно. Выберите другое время.'];

test('a guest books a free slot and gets the meeting with the owner offset', function () {
    $response = book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00', fields: [
        'guestTopic' => 'Запуск проекта',
        'guestComment' => "Первая строка\nВторая строка",
    ])
        ->assertCreated();

    $response->assertJson([
        'meetingType' => ['id' => 'intro', 'name' => 'Знакомство'],
        'start' => '2026-12-07T10:00:00+03:00',
        'end' => '2026-12-07T10:30:00+03:00',
        'guestName' => 'Анна Иванова',
        'guestEmail' => 'anna@example.com',
        'guestTopic' => 'Запуск проекта',
        'guestComment' => "Первая строка\nВторая строка",
    ]);
    expect($response->json('id'))->toBeString()->toHaveLength(26);
});

test('the topic is required and may be from 1 to 100 characters', function (string $topic) {
    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00', fields: ['guestTopic' => $topic])
        ->assertCreated()
        ->assertJsonPath('guestTopic', $topic);
})->with([
    'one character' => 'Я',
    '100 characters' => str_repeat('я', times: 100),
]);

test('the topic length is checked after trimming, so surrounding spaces do not count', function () {
    $topic = str_repeat('я', times: 100);

    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00', fields: ['guestTopic' => "  {$topic} \n"])
        ->assertCreated()
        ->assertJsonPath('guestTopic', $topic);
});

test('the contract allows a topic of 1 to 100 characters after trimming and rejects longer or blank ones', function (string $topic, bool $valid) {
    /** @var stdClass $contract */
    $contract = json_decode(
        json_encode(OpenApiSpecLoader::load('openapi'), JSON_THROW_ON_ERROR),
        flags: JSON_THROW_ON_ERROR,
    );
    $schema = (object) [
        '$schema' => 'https://json-schema.org/draft/2020-12/schema',
        '$ref' => '#/components/schemas/CreateMeetingRequest',
        'components' => $contract->components,
    ];

    $error = (new Validator)->validate((object) [
        'start' => '2026-12-07T10:00:00+03:00',
        'guestName' => 'Анна Иванова',
        'guestEmail' => 'anna@example.com',
        'guestTopic' => $topic,
    ], $schema)->error();

    expect($error === null)->toBe($valid);
})->with([
    'one character' => ['Я', true],
    '100 characters' => [str_repeat('я', times: 100), true],
    '100 characters with surrounding spaces and line breaks' => ['  '.str_repeat('я', times: 100)." \n", true],
    '100 characters outside BMP' => [str_repeat('😀', times: 100), true],
    'blank' => ['   ', false],
    'spaces and line breaks only' => [" \n\t ", false],
    '101 characters' => [str_repeat('я', times: 101), false],
    '101 characters with surrounding spaces' => ['  '.str_repeat('я', times: 101).'  ', false],
    '101 characters outside BMP' => [str_repeat('😀', times: 101), false],
]);

test('the comment is optional and empty after trimming means none', function () {
    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00')
        ->assertCreated()
        ->assertJsonPath('guestComment', null);

    book(meetingTypeId: 'intro', start: '2026-12-07T11:00:00+03:00', fields: ['guestComment' => "  \n\t "])
        ->assertCreated()
        ->assertJsonPath('guestComment', null);
});

test('the start may come with any offset', function () {
    book(meetingTypeId: 'consultation', start: '2026-12-07T07:00:00Z')
        ->assertCreated()
        ->assertJsonPath('start', '2026-12-07T10:00:00+03:00')
        ->assertJsonPath('end', '2026-12-07T11:00:00+03:00');
});

test('fields are trimmed, an empty comment is none, the email is kept as entered', function () {
    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00', fields: [
        'guestName' => '  Анна  ',
        'guestEmail' => ' Anna.Ivanova+Call@Example.COM ',
        'guestTopic' => "  Запуск проекта \n",
        'guestComment' => "  \n ",
    ])
        ->assertCreated()
        ->assertJsonPath('guestName', 'Анна')
        ->assertJsonPath('guestEmail', 'Anna.Ivanova+Call@Example.COM')
        ->assertJsonPath('guestTopic', 'Запуск проекта')
        ->assertJsonPath('guestComment', null);
});

test('one email may book any number of meetings', function () {
    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00')->assertCreated();
    book(meetingTypeId: 'intro', start: '2026-12-07T11:00:00+03:00')->assertCreated();
    book(meetingTypeId: 'consultation', start: '2026-12-08T10:00:00+03:00')->assertCreated();
});

test('the booked time is no longer a free slot of any meeting type', function () {
    book(meetingTypeId: 'consultation', start: '2026-12-07T10:00:00+03:00')->assertCreated();

    $intro = free_slots_of(meetingTypeId: 'intro');
    $consultation = free_slots_of(meetingTypeId: 'consultation');

    expect($intro)->toContain('2026-12-07T09:30:00+03:00', '2026-12-07T11:00:00+03:00')
        ->and($intro)->not->toContain('2026-12-07T10:00:00+03:00', '2026-12-07T10:30:00+03:00')
        ->and($consultation)->toContain('2026-12-07T09:00:00+03:00', '2026-12-07T11:00:00+03:00')
        ->and($consultation)->not->toContain('2026-12-07T09:30:00+03:00', '2026-12-07T10:00:00+03:00', '2026-12-07T10:30:00+03:00');
});

test('adjoining meetings are allowed: one may start when another ends and end when another starts', function () {
    book(meetingTypeId: 'consultation', start: '2026-12-07T10:00:00+03:00')->assertCreated();

    book(meetingTypeId: 'intro', start: '2026-12-07T11:00:00+03:00')->assertCreated();
    book(meetingTypeId: 'intro', start: '2026-12-07T09:30:00+03:00')->assertCreated();
});

test('a start overlapping a meeting of any type answers 409 slot_unavailable and books nothing', function (string $meetingTypeId, string $start) {
    book(meetingTypeId: 'consultation', start: '2026-12-07T10:00:00+03:00', fields: ['guestName' => 'Первый Гость'])->assertCreated();

    book($meetingTypeId, $start)->assertConflict()->assertExactJson(SLOT_UNAVAILABLE);

    expect(Meeting::query()->count())->toBe(1);
})->with([
    'the same start, the same type' => ['consultation', '2026-12-07T10:00:00+03:00'],
    'the same start, another type' => ['intro', '2026-12-07T10:00:00+03:00'],
    'inside, another type' => ['intro', '2026-12-07T10:30:00+03:00'],
    'ending inside' => ['consultation', '2026-12-07T09:30:00+03:00'],
]);

test('a start that is not a free slot right now answers 409 slot_unavailable', function (string $meetingTypeId, string $start) {
    book($meetingTypeId, $start)->assertConflict()->assertExactJson(SLOT_UNAVAILABLE);

    expect(Meeting::query()->count())->toBe(0);
})->with([
    'in the past' => ['intro', '2026-12-04T10:00:00+03:00'],
    'after the booking window' => ['intro', '2026-12-21T10:00:00+03:00'],
    'off the start step grid' => ['intro', '2026-12-07T10:15:00+03:00'],
    'before the workday' => ['intro', '2026-12-07T08:30:00+03:00'],
    'at the end of the workday' => ['intro', '2026-12-07T18:00:00+03:00'],
    'ending after the workday' => ['consultation', '2026-12-07T17:30:00+03:00'],
    'on a day off' => ['intro', '2026-12-12T10:00:00+03:00'],
]);

test('a start that has just passed is no longer free', function () {
    travelTo(new DateTimeImmutable('2026-12-07T07:00:00Z'));

    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00')->assertConflict()->assertExactJson(SLOT_UNAVAILABLE);
    book(meetingTypeId: 'intro', start: '2026-12-07T10:30:00+03:00')->assertCreated();
});

test('booking an unknown meeting type answers 404 not_found', function () {
    book(meetingTypeId: 'no-such-type', start: '2026-12-07T10:00:00+03:00')
        ->assertNotFound()
        ->assertExactJson(['code' => 'not_found', 'message' => 'Ресурс не найден.']);
});

test('a booking without guestTopic answers 422 validation_failed', function () {
    current_test()->withoutRequestValidation();

    postJson('/api/meeting-types/intro/meetings', [
        'start' => '2026-12-07T10:00:00+03:00',
        'guestName' => 'Анна Иванова',
        'guestEmail' => 'anna@example.com',
    ])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonPath('message', 'Проверьте введённые данные.')
        ->assertJsonPath('errors.guestTopic', ['Поле «тема встречи» обязательно.']);

    expect(Meeting::query()->count())->toBe(0);
});

test('invalid fields answer 422 validation_failed with Russian messages per field', function (array $fields, string $field, string $message) {
    current_test()->withoutRequestValidation();

    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00', fields: $fields)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonPath('message', 'Проверьте введённые данные.')
        ->assertJsonPath("errors.{$field}", [$message]);

    expect(Meeting::query()->count())->toBe(0);
})->with([
    'no start' => [['start' => null], 'start', 'Поле «время начала» обязательно.'],
    'start without an offset' => [['start' => '2026-12-07T10:00:00'], 'start', 'Укажите время начала в формате ISO 8601 со смещением, например 2026-12-08T10:00:00+03:00.'],
    'start that is no date' => [['start' => '2026-13-45T10:00:00+03:00'], 'start', 'Укажите время начала в формате ISO 8601 со смещением, например 2026-12-08T10:00:00+03:00.'],
    'no name' => [['guestName' => null], 'guestName', 'Поле «имя» обязательно.'],
    'blank name' => [['guestName' => '   '], 'guestName', 'Поле «имя» обязательно.'],
    'too long name' => [['guestName' => str_repeat('я', times: 101)], 'guestName', 'Поле «имя» должно содержать не больше 100 символов.'],
    'no email' => [['guestEmail' => ''], 'guestEmail', 'Поле «email» обязательно.'],
    'not an email' => [['guestEmail' => 'anna'], 'guestEmail', 'Поле «email» должно быть корректным адресом электронной почты.'],
    'too long email' => [['guestEmail' => str_repeat('a', times: 243).'@example.com'], 'guestEmail', 'Поле «email» должно содержать не больше 254 символов.'],
    'no topic' => [['guestTopic' => null], 'guestTopic', 'Поле «тема встречи» обязательно.'],
    'empty topic' => [['guestTopic' => ''], 'guestTopic', 'Поле «тема встречи» обязательно.'],
    'blank topic' => [['guestTopic' => '   '], 'guestTopic', 'Поле «тема встречи» обязательно.'],
    'topic of spaces and line breaks' => [['guestTopic' => "  \n\t "], 'guestTopic', 'Поле «тема встречи» обязательно.'],
    'too long topic' => [['guestTopic' => str_repeat('я', times: 101)], 'guestTopic', 'Поле «тема встречи» должно содержать не больше 100 символов.'],
    'too long topic after trimming' => [['guestTopic' => '  '.str_repeat('я', times: 101).'  '], 'guestTopic', 'Поле «тема встречи» должно содержать не больше 100 символов.'],
    'too long comment' => [['guestComment' => str_repeat('я', times: 1001)], 'guestComment', 'Поле «комментарий» должно содержать не больше 1000 символов.'],
]);

test('the longest values are accepted', function () {
    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00', fields: [
        'guestName' => str_repeat('я', times: 100),
        'guestEmail' => str_repeat('a', times: 242).'@example.com',
        'guestTopic' => str_repeat('я', times: 100),
        'guestComment' => str_repeat('я', times: 1000),
    ])->assertCreated();
});

test('a meeting written past the check is still rejected by the database and answers 409', function () {
    // Another writer commits an overlapping meeting between the check of the free slots and the insert.
    $rival = Meeting::factory()->makeOne([
        'meeting_type_id' => 'consultation',
        'starts_at' => new DateTimeImmutable('2026-12-07T09:30:00+03:00'),
        'ends_at' => new DateTimeImmutable('2026-12-07T10:30:00+03:00'),
    ]);
    $raced = false;
    DB::connection()->beforeExecuting(static function (string $query) use ($rival, &$raced): void {
        if (! $raced && str_starts_with($query, 'insert into "meetings"')) {
            $raced = true;
            $rival->save();
        }
    });

    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00')->assertConflict()->assertExactJson(SLOT_UNAVAILABLE);

    // The rival wrote inside the same test transaction, so the rollback of the Бронирование takes it too.
    expect($raced)->toBeTrue()
        ->and(Meeting::query()->where('meeting_type_id', 'intro')->exists())->toBeFalse();
});

test('a database that stays busy answers 503 service_unavailable with Retry-After, not a conflict', function () {
    // What PDO throws for SQLITE_BUSY once busy_timeout has passed.
    DB::connection()->beforeExecuting(static function (string $query): void {
        if (str_starts_with($query, 'insert into "meetings"')) {
            $busy = new PDOException('SQLSTATE[HY000]: General error: 5 database is locked');
            $busy->errorInfo = ['HY000', 5, 'database is locked'];

            throw $busy;
        }
    });

    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00')
        ->assertServiceUnavailable()
        ->assertHeader('Retry-After', '1')
        ->assertExactJson(['code' => 'service_unavailable', 'message' => 'Сервис временно занят. Повторите запрос.']);
});

test('a server failure of booking answers 500 internal_error', function () {
    Schema::drop('meetings');

    book(meetingTypeId: 'intro', start: '2026-12-07T10:00:00+03:00')
        ->assertInternalServerError()
        ->assertExactJson(['code' => 'internal_error', 'message' => 'Внутренняя ошибка сервера.']);
});

/*
 * The triggers of the meetings table, by direct writes that bypass Бронирование.
 */

/**
 * Writes a meeting of [start, end) straight into the table.
 */
function insert_meeting(string $start, string $end): Meeting
{
    return Meeting::factory()->between($start, $end)->createOne(['meeting_type_id' => 'intro']);
}

test('the database rejects an INSERT that overlaps a meeting', function (string $start, string $end) {
    insert_meeting(start: '2026-12-07T10:00:00+03:00', end: '2026-12-07T11:00:00+03:00');

    expect(fn () => insert_meeting($start, $end))->toThrow(QueryException::class, Meeting::OVERLAP_MARKER)
        ->and(Meeting::query()->count())->toBe(1);
})->with([
    'the same interval' => ['2026-12-07T10:00:00+03:00', '2026-12-07T11:00:00+03:00'],
    'inside' => ['2026-12-07T10:15:00+03:00', '2026-12-07T10:45:00+03:00'],
    'around' => ['2026-12-07T09:00:00+03:00', '2026-12-07T12:00:00+03:00'],
    'over the start, in another offset' => ['2026-12-07T06:30:00Z', '2026-12-07T07:30:00Z'],
    'over the end' => ['2026-12-07T10:59:00+03:00', '2026-12-07T11:30:00+03:00'],
]);

test('the database accepts an INSERT that adjoins a meeting', function () {
    insert_meeting(start: '2026-12-07T10:00:00+03:00', end: '2026-12-07T11:00:00+03:00');

    insert_meeting(start: '2026-12-07T11:00:00+03:00', end: '2026-12-07T11:30:00+03:00');
    insert_meeting(start: '2026-12-07T09:30:00+03:00', end: '2026-12-07T10:00:00+03:00');

    expect(Meeting::query()->count())->toBe(3);
});

test('the database rejects an UPDATE that makes a meeting overlap another one', function () {
    insert_meeting(start: '2026-12-07T10:00:00+03:00', end: '2026-12-07T11:00:00+03:00');
    $moved = insert_meeting(start: '2026-12-07T12:00:00+03:00', end: '2026-12-07T13:00:00+03:00');

    $moved->starts_at = new CarbonImmutable('2026-12-07T10:30:00+03:00');
    expect($moved->save(...))->toThrow(QueryException::class, Meeting::OVERLAP_MARKER)
        ->and($moved->fresh()?->starts_at->toIso8601String())->toBe('2026-12-07T09:00:00+00:00');
});

test('the database accepts an UPDATE of a meeting itself and one that adjoins another meeting', function () {
    insert_meeting(start: '2026-12-07T10:00:00+03:00', end: '2026-12-07T11:00:00+03:00');
    $moved = insert_meeting(start: '2026-12-07T12:00:00+03:00', end: '2026-12-07T13:00:00+03:00');

    // Overlaps only its own old interval.
    $moved->ends_at = new CarbonImmutable('2026-12-07T12:30:00+03:00');
    $moved->save();
    // Adjoins the other meeting.
    $moved->starts_at = new CarbonImmutable('2026-12-07T11:00:00+03:00');
    $moved->save();

    expect($moved->fresh()?->starts_at->toIso8601String())->toBe('2026-12-07T08:00:00+00:00');
});
