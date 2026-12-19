<?php

declare(strict_types=1);

use App\Models\MeetingType;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Response;

use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;

/*
 * Operation `createMeetingType` of api/main.tsp: the owner creates a meeting type, which joins the end of
 * the catalog.
 */

const ID_FORMAT_MESSAGE = 'Только строчные латинские буквы, цифры и дефис; дефис не в начале, не в конце и не два подряд.';

/**
 * Sends a valid request changed by $fields; a field given as null is left out of the request.
 *
 * @param  array<array-key, mixed>  $fields
 * @return TestResponse<Response>
 */
function create_meeting_type(array $fields = []): TestResponse
{
    return postJson('/api/meeting-types', array_filter([
        'id' => 'strategy-session',
        'name' => 'Стратегическая сессия',
        'description' => 'Разбор целей на квартал',
        'durationMinutes' => 90,
        ...$fields,
    ], static fn (mixed $value): bool => $value !== null));
}

test('the owner creates a meeting type and gets it back', function () {
    create_meeting_type(['description' => "Первая строка\nВторая строка"])
        ->assertCreated()
        ->assertExactJson([
            'id' => 'strategy-session',
            'name' => 'Стратегическая сессия',
            'description' => "Первая строка\nВторая строка",
            'durationMinutes' => 90,
        ]);
});

test('a created meeting type joins the end of the catalog and has its own guest page', function () {
    MeetingType::factory()->create(['id' => 'intro']);

    create_meeting_type()->assertCreated();

    getJson('/api/meeting-types')->assertOk()->assertJsonPath('items.*.id', ['intro', 'strategy-session']);
    getJson('/api/meeting-types/strategy-session')->assertOk()->assertJsonPath('name', 'Стратегическая сессия');
});

test('the name and the description are trimmed, an empty description is none', function (array $fields) {
    create_meeting_type(['name' => '  Сессия  ', ...$fields])
        ->assertCreated()
        ->assertJsonPath('name', 'Сессия')
        ->assertJsonPath('description', null);
})->with([
    'blank description' => [['description' => " \n  "]],
    'no description' => [['description' => null]],
]);

test('a meeting type longer than the workday is created and simply has no free slots', function () {
    create_meeting_type(['durationMinutes' => 720])->assertCreated();

    getJson('/api/meeting-types/strategy-session/slots')->assertOk()->assertJsonPath('slots', []);
});

test('the shortest and the longest values are accepted', function (array $fields) {
    create_meeting_type($fields)->assertCreated();
})->with([
    'shortest' => [['id' => 'abc', 'name' => 'Я', 'durationMinutes' => 5]],
    'longest' => [[
        'id' => str_repeat('a', times: 64),
        'name' => str_repeat('я', times: 100),
        'description' => str_repeat('я', times: 1000),
        'durationMinutes' => 720,
    ]],
    'any whole number of minutes' => [['durationMinutes' => 37]],
]);

test('an id that is already taken answers 422 with a field error of id', function () {
    MeetingType::factory()->create(['id' => 'strategy-session', 'name' => 'Старое название']);

    create_meeting_type()
        ->assertUnprocessable()
        ->assertExactJson([
            'code' => 'validation_failed',
            'message' => 'Проверьте введённые данные.',
            'errors' => ['id' => ['Этот идентификатор уже занят. Выберите другой.']],
        ]);

    getJson('/api/meeting-types/strategy-session')->assertOk()->assertJsonPath('name', 'Старое название');
});

test('an id taken by another writer between the check and the insert is the same field error', function () {
    // Another owner request inserts the same id after validation, right before this insert.
    $raced = false;
    DB::connection()->beforeExecuting(static function (string $query) use (&$raced): void {
        if (! $raced && str_starts_with($query, 'insert into "meeting_types"')) {
            $raced = true;
            MeetingType::factory()->create(['id' => 'strategy-session']);
        }
    });

    create_meeting_type()
        ->assertUnprocessable()
        ->assertJsonPath('errors.id', ['Этот идентификатор уже занят. Выберите другой.']);
    expect($raced)->toBeTrue();
});

test('invalid fields answer 422 validation_failed with Russian messages per field', function (array $fields, string $field, string $message) {
    current_test()->withoutRequestValidation();

    create_meeting_type($fields)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonPath('message', 'Проверьте введённые данные.')
        ->assertJsonPath("errors.{$field}", [$message]);

    expect(MeetingType::query()->count())->toBe(0);
})->with([
    'no id' => [['id' => null], 'id', 'Поле «идентификатор» обязательно.'],
    'too short id' => [['id' => 'ab'], 'id', 'Поле «идентификатор» должно содержать не меньше 3 символов.'],
    'too long id' => [['id' => str_repeat('a', times: 65)], 'id', 'Поле «идентификатор» должно содержать не больше 64 символов.'],
    'upper case in id' => [['id' => 'Strategy'], 'id', ID_FORMAT_MESSAGE],
    'cyrillic id' => [['id' => 'сессия'], 'id', ID_FORMAT_MESSAGE],
    'hyphen at the start of id' => [['id' => '-session'], 'id', ID_FORMAT_MESSAGE],
    'hyphen at the end of id' => [['id' => 'session-'], 'id', ID_FORMAT_MESSAGE],
    'two hyphens in id' => [['id' => 'strategy--session'], 'id', ID_FORMAT_MESSAGE],
    'underscore in id' => [['id' => 'strategy_session'], 'id', ID_FORMAT_MESSAGE],
    'no name' => [['name' => null], 'name', 'Поле «название» обязательно.'],
    'blank name' => [['name' => '   '], 'name', 'Поле «название» обязательно.'],
    'too long name' => [['name' => str_repeat('я', times: 101)], 'name', 'Поле «название» должно содержать не больше 100 символов.'],
    'too long description' => [['description' => str_repeat('я', times: 1001)], 'description', 'Поле «описание» должно содержать не больше 1000 символов.'],
    'no duration' => [['durationMinutes' => null], 'durationMinutes', 'Поле «длительность» обязательно.'],
    'fractional duration' => [['durationMinutes' => 30.5], 'durationMinutes', 'Поле «длительность» должно быть целым числом.'],
    'duration as a string' => [['durationMinutes' => '30'], 'durationMinutes', 'Поле «длительность» должно быть целым числом.'],
    'too short duration' => [['durationMinutes' => 4], 'durationMinutes', 'Поле «длительность» должно быть от 5 до 720.'],
    'too long duration' => [['durationMinutes' => 721], 'durationMinutes', 'Поле «длительность» должно быть от 5 до 720.'],
]);

test('a database that stays busy answers 503 service_unavailable with Retry-After', function () {
    // What PDO throws for SQLITE_BUSY once busy_timeout has passed.
    DB::connection()->beforeExecuting(static function (string $query): void {
        if (str_starts_with($query, 'insert into "meeting_types"')) {
            $busy = new PDOException('SQLSTATE[HY000]: General error: 5 database is locked');
            $busy->errorInfo = ['HY000', 5, 'database is locked'];

            throw $busy;
        }
    });

    create_meeting_type()
        ->assertServiceUnavailable()
        ->assertHeader('Retry-After', '1')
        ->assertExactJson(['code' => 'service_unavailable', 'message' => 'Сервис временно занят. Повторите запрос.']);
});

test('a server failure of creating a meeting type answers 500 internal_error', function () {
    // The meetings table references meeting types; dropping it first keeps the failure on meeting_types.
    Schema::drop('meetings');
    Schema::drop('meeting_types');

    create_meeting_type()
        ->assertInternalServerError()
        ->assertExactJson(['code' => 'internal_error', 'message' => 'Внутренняя ошибка сервера.']);
});
