<?php

declare(strict_types=1);

use App\Models\MeetingType;
use Illuminate\Support\Facades\Artisan;

/*
 * e2e:prepare recreates the e2e SQLite file; it must refuse to touch any other database.
 * Each refusal leaves the current database untouched.
 */

test('e2e:prepare refuses to run outside APP_ENV=e2e', function () {
    MeetingType::factory()->create(['id' => 'keep-me']);
    config(['database.connections.sqlite.database' => database_path('e2e.sqlite')]);

    expect(Artisan::call('e2e:prepare'))->toBe(1)
        ->and(Artisan::output())->toContain('APP_ENV=e2e');

    expect(MeetingType::query()->pluck('id')->all())->toBe(['keep-me']);
});

test('e2e:prepare refuses a database other than the e2e file', function (string $database) {
    MeetingType::factory()->create(['id' => 'keep-me']);
    app()->detectEnvironment(fn () => 'e2e');
    config(['database.connections.sqlite.database' => $database]);

    expect(Artisan::call('e2e:prepare'))->toBe(1)
        ->and(Artisan::output())->toContain(database_path('e2e.sqlite'));

    expect(MeetingType::query()->pluck('id')->all())->toBe(['keep-me']);
})->with([
    'the development database' => fn () => database_path('database.sqlite'),
    'an in-memory database' => ':memory:',
]);

test('e2e:prepare refuses a non-SQLite connection', function () {
    app()->detectEnvironment(fn () => 'e2e');
    // The default connection stays [sqlite] (RefreshDatabase rolls it back); only its configured driver changes.
    config([
        'database.connections.sqlite.driver' => 'pgsql',
        'database.connections.sqlite.database' => database_path('e2e.sqlite'),
    ]);

    expect(Artisan::call('e2e:prepare'))->toBe(1)
        ->and(Artisan::output())->toContain('SQLite');
});
