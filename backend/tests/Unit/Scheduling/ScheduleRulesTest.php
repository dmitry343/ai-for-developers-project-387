<?php

declare(strict_types=1);

use App\Scheduling\InvalidScheduleConfiguration;
use App\Scheduling\ScheduleRules;

/*
 * Правила расписания come from CALENDAR_* variables; an invalid value must stop the app with an error
 * that names the variable (see also tests/Feature/ScheduleConfigurationTest.php).
 */

test('valid rules are read from the config values', function () {
    $rules = ScheduleRules::fromConfig([
        'timezone' => 'Asia/Novosibirsk',
        'working_days' => ' 5, 1,3 ,1',
        'workday_start' => '08:15',
        'workday_end' => '23:59',
        'start_step_minutes' => '45',
    ]);

    expect($rules->timeZone)->toBe('Asia/Novosibirsk')
        ->and($rules->workingDays)->toBe([1, 3, 5])
        ->and($rules->workdayStartMinutes)->toBe(8 * 60 + 15)
        ->and($rules->workdayEndMinutes)->toBe(23 * 60 + 59)
        ->and($rules->startStepMinutes)->toBe(45);
});

test('an invalid value is rejected with an error that names its variable', function (array $override, string $message) {
    $config = [
        'timezone' => 'Europe/Moscow',
        'working_days' => '1,2,3,4,5',
        'workday_start' => '09:00',
        'workday_end' => '18:00',
        'start_step_minutes' => '30',
        ...$override,
    ];

    expect(fn () => ScheduleRules::fromConfig($config))
        ->toThrow(InvalidScheduleConfiguration::class, $message);
})->with([
    'unknown time zone' => [['timezone' => 'Mars/Olympus'], 'CALENDAR_TIMEZONE must be an IANA time zone name'],
    'offset instead of a zone' => [['timezone' => '+03:00'], 'CALENDAR_TIMEZONE'],
    'time zone in wrong case' => [['timezone' => 'europe/moscow'], 'CALENDAR_TIMEZONE'],
    'empty working days' => [['working_days' => ''], 'CALENDAR_WORKING_DAYS must be a comma-separated list'],
    'day out of range' => [['working_days' => '1,8'], 'CALENDAR_WORKING_DAYS'],
    'day zero' => [['working_days' => '0,1'], 'CALENDAR_WORKING_DAYS'],
    'day names' => [['working_days' => 'mon,tue'], 'CALENDAR_WORKING_DAYS'],
    'trailing comma' => [['working_days' => '1,2,'], 'CALENDAR_WORKING_DAYS'],
    'start without leading zero' => [['workday_start' => '9:00'], 'CALENDAR_WORKDAY_START must be a time of day in the HH:MM format'],
    'end past midnight' => [['workday_end' => '24:00'], 'CALENDAR_WORKDAY_END'],
    'minutes out of range' => [['workday_end' => '18:60'], 'CALENDAR_WORKDAY_END'],
    'start equal to end' => [['workday_start' => '18:00'], 'CALENDAR_WORKDAY_START must be earlier than CALENDAR_WORKDAY_END'],
    'start after end' => [['workday_start' => '19:00'], 'CALENDAR_WORKDAY_START must be earlier'],
    'zero step' => [['start_step_minutes' => '0'], 'CALENDAR_START_STEP_MINUTES must be a whole number of minutes greater than 0'],
    'negative step' => [['start_step_minutes' => '-30'], 'CALENDAR_START_STEP_MINUTES'],
    'fractional step' => [['start_step_minutes' => '7.5'], 'CALENDAR_START_STEP_MINUTES'],
    'empty step' => [['start_step_minutes' => ''], 'CALENDAR_START_STEP_MINUTES'],
]);

test('the error message shows the rejected value', function () {
    expect(fn () => ScheduleRules::fromConfig([
        'timezone' => 'Europe/Moskow',
        'working_days' => '1,2,3,4,5',
        'workday_start' => '09:00',
        'workday_end' => '18:00',
        'start_step_minutes' => '30',
    ]))->toThrow(InvalidScheduleConfiguration::class, 'got "Europe/Moskow"');
});
