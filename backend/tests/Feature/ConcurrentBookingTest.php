<?php

declare(strict_types=1);

use App\Scheduling\FreeSlots;
use App\Scheduling\ScheduleRules;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Process\ProcessResult;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Process\Pool;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;

/*
 * Concurrent Бронирования (docs/adr/0002-sqlite-everywhere-db-enforced-no-overlap.md): ten separate PHP
 * processes (tests/Concurrency/book-meeting.php), each with its own connection to one temporary SQLite
 * file, start on a barrier and book at once. Exactly one wins; the others get the domain conflict, never
 * SQLITE_BUSY. `:memory:` and the transaction of RefreshDatabase cannot show this, so the processes work
 * on their own database file on real time; slots are taken a few days ahead.
 */

const GUESTS = 10;

afterEach(function () {
    DB::purge('concurrency');
    File::deleteDirectory(concurrency_directory());
});

/**
 * The temporary directory of this test process: the database file and the barrier.
 */
function concurrency_directory(): string
{
    return sys_get_temp_dir().'/calendar-concurrency-'.(string) getmypid();
}

/**
 * A fresh, migrated database file with two meeting types, also open as connection `concurrency`.
 */
function fresh_concurrency_database(): string
{
    File::deleteDirectory(concurrency_directory());
    File::ensureDirectoryExists(concurrency_directory());
    $database = concurrency_directory().'/database.sqlite';
    touch($database);

    $migrated = Process::path(base_path())
        ->env(['DB_CONNECTION' => 'sqlite', 'DB_DATABASE' => $database])
        ->run([PHP_BINARY, 'artisan', 'migrate', '--force']);
    expect($migrated->exitCode())->toBe(0, $migrated->errorOutput());

    config(['database.connections.concurrency' => [
        ...config()->array('database.connections.sqlite'),
        'database' => $database,
    ]]);
    DB::connection('concurrency')->table('meeting_types')->insert([
        ['id' => 'intro', 'name' => 'Знакомство', 'duration_minutes' => 30],
        ['id' => 'consultation', 'name' => 'Консультация', 'duration_minutes' => 60],
    ]);

    return $database;
}

/**
 * A free start of a 60-minute meeting at least two days ahead, so that it stays free while the test runs.
 */
function consultation_start_ahead(): CarbonImmutable
{
    $now = CarbonImmutable::now();
    $slots = FreeSlots::compute(app(ScheduleRules::class), durationMinutes: 60, now: $now, busy: []);
    foreach ($slots as $slot) {
        if ($slot->greaterThan($now->addDays(2))) {
            return $slot;
        }
    }

    throw new LogicException('No free slot two days ahead: check the default schedule rules.');
}

/**
 * Starts one process per Бронирование, releases them together and returns the HTTP status of each.
 *
 * @param  list<array{string, CarbonImmutable}>  $bookings  meeting type id and start of each guest
 * @return list<int>
 */
function book_at_once(string $database, array $bookings): array
{
    $barrier = concurrency_directory().'/barrier';
    File::ensureDirectoryExists($barrier);

    $pool = Process::pool(static function (Pool $pool) use ($database, $barrier, $bookings): void {
        foreach ($bookings as $guest => [$meetingTypeId, $start]) {
            $pool->path(base_path())
                ->env(['DB_CONNECTION' => 'sqlite', 'DB_DATABASE' => $database])
                ->timeout(60)
                ->command([
                    PHP_BINARY,
                    'tests/Concurrency/book-meeting.php',
                    $meetingTypeId,
                    $start->toIso8601String(),
                    'Гость '.($guest + 1),
                    $barrier,
                ]);
        }
    })->start();

    $deadline = microtime(true) + 30;
    while (count(File::glob($barrier.'/ready-*')) < count($bookings)) {
        if (microtime(true) > $deadline) {
            $pool->stop();

            throw new RuntimeException('The booking processes did not get ready in 30 seconds.');
        }
        usleep(5_000);
    }
    touch($barrier.'/go');

    $statuses = [];
    /** @var ProcessResult $result */
    foreach ($pool->wait()->collect() as $result) {
        expect($result->exitCode())->toBe(0, $result->errorOutput());
        /** @var array{status: int} $response */
        $response = json_decode($result->output(), associative: true, flags: JSON_THROW_ON_ERROR);
        $statuses[] = $response['status'];
    }
    sort($statuses);

    return $statuses;
}

/**
 * Meetings of the database file, and every pair of them that overlaps.
 *
 * @return array{meetings: int, overlapping: int}
 */
function stored_meetings(): array
{
    $connection = DB::connection('concurrency');

    return [
        'meetings' => $connection->table('meetings')->count(),
        'overlapping' => $connection->table('meetings as a')
            ->join('meetings as b', static function (JoinClause $join): void {
                $join->on('a.id', '<', 'b.id')
                    ->whereColumn('a.starts_at', '<', 'b.ends_at')
                    ->whereColumn('a.ends_at', '>', 'b.starts_at');
            })
            ->count(),
    ];
}

test('ten guests booking the same slot at once: exactly one wins, nine get the conflict, none SQLITE_BUSY', function () {
    $start = consultation_start_ahead();

    $statuses = book_at_once(
        fresh_concurrency_database(),
        array_fill(start_index: 0, count: GUESTS, value: ['consultation', $start]),
    );

    expect($statuses)->toBe([201, ...array_fill(start_index: 0, count: GUESTS - 1, value: 409)])
        ->and(stored_meetings())->toBe(['meetings' => 1, 'overlapping' => 0]);
});

test('ten guests booking overlapping slots of different meeting types at once: exactly one wins', function () {
    // A consultation 10:00–11:00 and an intro 10:30–11:00: different starts, overlapping time.
    $consultation = consultation_start_ahead();
    $intro = $consultation->addMinutes(30);

    $bookings = [];
    for ($guest = 0; $guest < GUESTS; $guest++) {
        $bookings[] = $guest % 2 === 0 ? ['consultation', $consultation] : ['intro', $intro];
    }

    expect(book_at_once(fresh_concurrency_database(), $bookings))
        ->toBe([201, ...array_fill(start_index: 0, count: GUESTS - 1, value: 409)])
        ->and(stored_meetings())->toBe(['meetings' => 1, 'overlapping' => 0]);
});
