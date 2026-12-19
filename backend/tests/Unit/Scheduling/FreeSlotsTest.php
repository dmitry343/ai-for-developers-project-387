<?php

declare(strict_types=1);

use App\Scheduling\BusyInterval;
use App\Scheduling\FreeSlots;
use App\Scheduling\ScheduleRules;
use Carbon\CarbonImmutable;

/*
 * Свободные слоты: the one pure function behind both the guest calendar and Бронирование.
 * Every expected moment is written out by hand from the rules of the specification
 * (dmitry343/ai-for-developers-project-386#45).
 */

/**
 * Schedule rules from the defaults of config/calendar.php with some values overridden.
 *
 * @param  array<string, string>  $overrides
 */
function schedule_rules(array $overrides = []): ScheduleRules
{
    return ScheduleRules::fromConfig([
        'timezone' => 'Europe/Moscow',
        'working_days' => '1,2,3,4,5',
        'workday_start' => '09:00',
        'workday_end' => '18:00',
        'start_step_minutes' => '30',
        ...$overrides,
    ]);
}

/**
 * Free slots as ISO 8601 strings with the owner's offset, as the API sends them.
 *
 * @param  list<BusyInterval>  $busy
 * @return list<string>
 */
function free_slots(ScheduleRules $rules, int $durationMinutes, string $now, array $busy = []): array
{
    return array_map(
        static fn (CarbonImmutable $slot): string => $slot->toIso8601String(),
        FreeSlots::compute($rules, $durationMinutes, CarbonImmutable::parse($now), $busy),
    );
}

/**
 * The free slots of one owner day (YYYY-MM-DD).
 *
 * @param  list<string>  $slots
 * @return list<string>
 */
function slots_on(array $slots, string $date): array
{
    return array_values(array_filter($slots, static fn (string $slot): bool => str_starts_with($slot, $date)));
}

function busy(string $start, string $end): BusyInterval
{
    return new BusyInterval(CarbonImmutable::parse($start), CarbonImmutable::parse($end));
}

test('starts follow the start step from the beginning of the workday', function () {
    // Sunday noon: the window runs from Sunday 6 to Saturday 19 December 2026.
    $monday = slots_on(free_slots(schedule_rules(), durationMinutes: 30, now: '2026-12-06T12:00:00+03:00'), date: '2026-12-07');

    expect($monday)->toHaveCount(18)
        ->and($monday[0])->toBe('2026-12-07T09:00:00+03:00')
        ->and($monday[1])->toBe('2026-12-07T09:30:00+03:00')
        ->and($monday[17])->toBe('2026-12-07T17:30:00+03:00');
});

test('the grid counts from a workday start that is not on the hour', function () {
    $rules = schedule_rules(['workday_start' => '09:15', 'workday_end' => '11:00']);

    expect(slots_on(free_slots($rules, durationMinutes: 30, now: '2026-12-06T12:00:00+03:00'), date: '2026-12-07'))->toBe([
        '2026-12-07T09:15:00+03:00',
        '2026-12-07T09:45:00+03:00',
        '2026-12-07T10:15:00+03:00',
    ]);
});

test('the meeting fits into the workday: the last start may end exactly at its end', function (int $duration, string $lastStart) {
    $monday = slots_on(free_slots(schedule_rules(), $duration, now: '2026-12-06T12:00:00+03:00'), date: '2026-12-07');

    expect($monday[count($monday) - 1])->toBe($lastStart);
})->with([
    '60 minutes' => [60, '2026-12-07T17:00:00+03:00'],
    '45 minutes' => [45, '2026-12-07T17:00:00+03:00'],
    '90 minutes' => [90, '2026-12-07T16:30:00+03:00'],
]);

test('days outside the working days have no slots', function () {
    $slots = free_slots(schedule_rules(['working_days' => '2,4']), durationMinutes: 30, now: '2026-12-06T12:00:00+03:00');

    expect(slots_on($slots, date: '2026-12-07'))->toBeEmpty()
        ->and(slots_on($slots, date: '2026-12-08'))->not->toBeEmpty()
        ->and(slots_on($slots, date: '2026-12-09'))->toBeEmpty()
        ->and(slots_on($slots, date: '2026-12-10'))->not->toBeEmpty()
        ->and(slots_on($slots, date: '2026-12-12'))->toBeEmpty()
        ->and(slots_on($slots, date: '2026-12-13'))->toBeEmpty();
});

test('the booking window is today and the next 13 days in the owner time zone', function () {
    $rules = schedule_rules(['working_days' => '1,2,3,4,5,6,7']);

    // 23:30 UTC on Sunday 6 December is already 02:30 on Monday 7 December in Moscow.
    $slots = free_slots($rules, durationMinutes: 30, now: '2026-12-06T23:30:00Z');

    expect($slots[0])->toBe('2026-12-07T09:00:00+03:00')
        ->and($slots[count($slots) - 1])->toBe('2026-12-20T17:30:00+03:00')
        ->and(slots_on($slots, date: '2026-12-21'))->toBeEmpty();

    $window = $rules->bookingWindowAt(CarbonImmutable::parse('2026-12-06T23:30:00Z'));
    expect($window->start->toIso8601String())->toBe('2026-12-07T00:00:00+03:00')
        ->and($window->end->toIso8601String())->toBe('2026-12-21T00:00:00+03:00');
});

test('a slot must start strictly after now, with no extra margin', function (string $now, string $firstSlot) {
    expect(free_slots(schedule_rules(), durationMinutes: 30, now: $now)[0])->toBe($firstSlot);
})->with([
    'just before a start' => ['2026-12-07T09:59:59+03:00', '2026-12-07T10:00:00+03:00'],
    'exactly at a start' => ['2026-12-07T10:00:00+03:00', '2026-12-07T10:30:00+03:00'],
    'just after a start' => ['2026-12-07T10:00:01+03:00', '2026-12-07T10:30:00+03:00'],
    'after the workday' => ['2026-12-07T18:00:00+03:00', '2026-12-08T09:00:00+03:00'],
]);

test('a start whose meeting would overlap a busy interval is not a free slot; the grid does not shift', function () {
    $slots = free_slots(schedule_rules(), durationMinutes: 30, now: '2026-12-06T12:00:00+03:00', busy: [
        busy(start: '2026-12-07T09:00:00+03:00', end: '2026-12-07T09:45:00+03:00'),
    ]);

    expect(array_slice(slots_on($slots, date: '2026-12-07'), offset: 0, length: 2))->toBe([
        '2026-12-07T10:00:00+03:00',
        '2026-12-07T10:30:00+03:00',
    ]);
});

test('a meeting may adjoin a busy interval on either side', function () {
    // 11:00–12:00 in Moscow, given in UTC: busy intervals of any offset compare as instants.
    $slots = free_slots(schedule_rules(), durationMinutes: 60, now: '2026-12-06T12:00:00+03:00', busy: [
        busy(start: '2026-12-07T08:00:00Z', end: '2026-12-07T09:00:00Z'),
    ]);

    $monday = slots_on($slots, date: '2026-12-07');
    expect($monday)->toContain('2026-12-07T10:00:00+03:00')
        ->and($monday)->not->toContain('2026-12-07T10:30:00+03:00')
        ->and($monday)->not->toContain('2026-12-07T11:00:00+03:00')
        ->and($monday)->not->toContain('2026-12-07T11:30:00+03:00')
        ->and($monday)->toContain('2026-12-07T12:00:00+03:00');
});

test('busy intervals of other days or outside the workday change nothing', function () {
    $free = free_slots(schedule_rules(), durationMinutes: 30, now: '2026-12-06T12:00:00+03:00');

    expect(free_slots(schedule_rules(), durationMinutes: 30, now: '2026-12-06T12:00:00+03:00', busy: [
        busy(start: '2026-12-07T18:00:00+03:00', end: '2026-12-07T20:00:00+03:00'),
        busy(start: '2026-12-01T09:00:00+03:00', end: '2026-12-01T18:00:00+03:00'),
    ]))->toBe($free);
});

test('a meeting longer than the workday has no slots; one exactly as long starts only at its beginning', function () {
    expect(free_slots(schedule_rules(), durationMinutes: 541, now: '2026-12-06T12:00:00+03:00'))->toBeEmpty()
        ->and(slots_on(free_slots(schedule_rules(), durationMinutes: 540, now: '2026-12-06T12:00:00+03:00'), date: '2026-12-07'))
        ->toBe(['2026-12-07T09:00:00+03:00']);
});

test('slots come in ascending order without duplicates', function () {
    $slots = free_slots(schedule_rules(['start_step_minutes' => '7']), durationMinutes: 5, now: '2026-12-06T12:00:00+03:00');
    $sorted = $slots;
    sort($sorted);

    expect($slots)->toBe(array_values(array_unique($sorted)));
});

test('spring forward: workday hours stay the same by the clock and a start that does not exist is skipped', function () {
    // Berlin moves from 02:00 CET to 03:00 CEST on Sunday 28 March 2027.
    $rules = schedule_rules([
        'timezone' => 'Europe/Berlin',
        'working_days' => '1,2,3,4,5,6,7',
        'workday_start' => '01:00',
        'workday_end' => '05:00',
    ]);
    $slots = free_slots($rules, durationMinutes: 30, now: '2027-03-25T12:00:00+01:00');

    expect(slots_on($slots, date: '2027-03-27')[0])->toBe('2027-03-27T01:00:00+01:00')
        ->and(slots_on($slots, date: '2027-03-28'))->toBe([
            '2027-03-28T01:00:00+01:00',
            '2027-03-28T01:30:00+01:00',
            '2027-03-28T03:00:00+02:00',
            '2027-03-28T03:30:00+02:00',
            '2027-03-28T04:00:00+02:00',
            '2027-03-28T04:30:00+02:00',
        ])
        ->and(slots_on($slots, date: '2027-03-29')[0])->toBe('2027-03-29T01:00:00+02:00');
});

test('fall back: a start that occurs twice is taken at its first occurrence', function () {
    // Berlin moves from 03:00 CEST back to 02:00 CET on Sunday 25 October 2026.
    $rules = schedule_rules([
        'timezone' => 'Europe/Berlin',
        'working_days' => '1,2,3,4,5,6,7',
        'workday_start' => '01:00',
        'workday_end' => '04:00',
    ]);
    $slots = free_slots($rules, durationMinutes: 30, now: '2026-10-20T12:00:00+02:00');

    expect(slots_on($slots, date: '2026-10-25'))->toBe([
        '2026-10-25T01:00:00+02:00',
        '2026-10-25T01:30:00+02:00',
        '2026-10-25T02:00:00+02:00',
        '2026-10-25T02:30:00+02:00',
        '2026-10-25T03:00:00+01:00',
        '2026-10-25T03:30:00+01:00',
    ]);
});

test('across a time change the workday starts at the same clock time', function () {
    $slots = free_slots(schedule_rules(['timezone' => 'Europe/Berlin']), durationMinutes: 30, now: '2027-03-24T12:00:00+01:00');

    expect(slots_on($slots, date: '2027-03-26')[0])->toBe('2027-03-26T09:00:00+01:00')
        ->and(slots_on($slots, date: '2027-03-29')[0])->toBe('2027-03-29T09:00:00+02:00');
});
