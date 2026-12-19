<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Process;

/*
 * The application itself refuses to start with invalid schedule rules: a real `php artisan` process
 * boots with the CALENDAR_* variables of the environment (the rules of each value are in
 * tests/Unit/Scheduling/ScheduleRulesTest.php).
 */

test('the application starts with the default schedule rules', function () {
    $result = Process::path(base_path())->run([PHP_BINARY, 'artisan', 'about', '--only=environment']);

    expect($result->exitCode())->toBe(0);
});

test('invalid schedule rules stop the application at start with an error naming the variable', function (string $variable, string $value) {
    $result = Process::path(base_path())
        ->env([$variable => $value])
        ->run([PHP_BINARY, 'artisan', 'about', '--only=environment']);

    expect($result->exitCode())->not->toBe(0)
        ->and($result->output().$result->errorOutput())
        ->toContain('Invalid calendar configuration')
        ->toContain($variable);
})->with([
    ['CALENDAR_TIMEZONE', 'Europe/Moskow'],
    ['CALENDAR_WORKING_DAYS', '1-5'],
    ['CALENDAR_WORKDAY_START', '9am'],
    ['CALENDAR_WORKDAY_END', '08:00'],
    ['CALENDAR_START_STEP_MINUTES', '0'],
]);
