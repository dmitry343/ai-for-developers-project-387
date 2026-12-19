<?php

declare(strict_types=1);

namespace App\Scheduling;

use Carbon\CarbonImmutable;

/**
 * Свободные слоты: the single source of truth for showing free time and for checking a Бронирование.
 * A pure function of its input; the caller passes the current moment and the busy intervals of every
 * Встреча of any Тип встречи (docs/adr/0002-sqlite-everywhere-db-enforced-no-overlap.md).
 */
final class FreeSlots
{
    /**
     * Every start at which a meeting of the given length can be booked at `$now`, ascending, without
     * duplicates, in the owner time zone. A start is free when it
     * - lies on the start step counted from the start of the workday, on a working day;
     * - falls on a day of the booking window (owner time zone) and is strictly later than `$now`;
     * - lets the meeting end no later than the end of the workday;
     * - does not overlap any busy interval (touching ends are allowed).
     *
     * Local times are owner wall-clock times: a time skipped by a clock change is not a slot, a time
     * that occurs twice is taken at its first occurrence.
     *
     * @param  iterable<BusyInterval>  $busy
     * @return list<CarbonImmutable>
     */
    public static function compute(
        ScheduleRules $rules,
        int $durationMinutes,
        CarbonImmutable $now,
        iterable $busy,
    ): array {
        $busy = is_array($busy) ? $busy : iterator_to_array($busy, preserve_keys: false);
        $window = $rules->bookingWindowAt($now);
        $clock = new OwnerClock($rules->timeZone);
        $slots = [];

        for ($day = 0; $day < BookingWindow::DAYS; $day++) {
            $date = $window->start->addDays($day);
            if (! in_array($date->dayOfWeekIso, $rules->workingDays, strict: true)) {
                continue;
            }

            $workdayEnd = $clock->atOrAfterGap($date, $rules->workdayEndMinutes);

            for (
                $minutes = $rules->workdayStartMinutes;
                $minutes + $durationMinutes <= $rules->workdayEndMinutes;
                $minutes += $rules->startStepMinutes
            ) {
                $start = $clock->at($date, $minutes);
                if ($start === null || $start->lessThanOrEqualTo($now)) {
                    continue;
                }

                $end = $start->addMinutes($durationMinutes);
                if ($end->greaterThan($workdayEnd) || self::overlapsAny($start, $end, $busy)) {
                    continue;
                }

                $slots[$start->getTimestamp()] = $start;
            }
        }

        ksort($slots);

        return array_values($slots);
    }

    /**
     * @param  array<array-key, BusyInterval>  $busy
     */
    private static function overlapsAny(CarbonImmutable $start, CarbonImmutable $end, array $busy): bool
    {
        foreach ($busy as $interval) {
            if ($interval->overlaps($start, $end)) {
                return true;
            }
        }

        return false;
    }
}
