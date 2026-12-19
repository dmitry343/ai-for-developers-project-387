<?php

declare(strict_types=1);

namespace App\Scheduling;

use Carbon\CarbonImmutable;
use DateTimeZone;

/**
 * Local wall-clock times of the owner time zone on a given date, as moments. Clock changes follow the
 * specification: a time skipped by moving the clock forward does not exist, a time that occurs twice
 * is taken at its first occurrence.
 */
final readonly class OwnerClock
{
    private const int TWO_DAYS = 2 * 24 * 60 * 60;

    public function __construct(
        private string $timeZone,
    ) {}

    /**
     * The moment of the wall-clock time `$minutes` after local midnight of the date, at its first
     * occurrence; null when a clock change skips it.
     */
    public function at(CarbonImmutable $date, int $minutes): ?CarbonImmutable
    {
        $local = self::localDateTime($date, $minutes);
        $wallAsUtc = CarbonImmutable::parse($local, 'UTC');

        // Each offset in force around that day gives one candidate; a candidate is real when it shows the
        // same wall-clock time. Two real candidates mean the time occurs twice: the earlier one wins.
        $transitions = (new DateTimeZone($this->timeZone))->getTransitions(
            $wallAsUtc->getTimestamp() - self::TWO_DAYS,
            $wallAsUtc->getTimestamp() + self::TWO_DAYS,
        );
        $first = null;
        foreach ($transitions === false ? [] : $transitions as $transition) {
            $candidate = $wallAsUtc->subSeconds($transition['offset'])->setTimezone($this->timeZone);
            if ($candidate->format('Y-m-d H:i') === $local && ($first === null || $candidate->lessThan($first))) {
                $first = $candidate;
            }
        }

        return $first;
    }

    /**
     * Like at(), but a time skipped by a clock change becomes the moment right after the gap.
     */
    public function atOrAfterGap(CarbonImmutable $date, int $minutes): CarbonImmutable
    {
        return $this->at($date, $minutes)
            ?? CarbonImmutable::parse(self::localDateTime($date, $minutes), $this->timeZone);
    }

    /**
     * `Y-m-d H:i` of the date at the given minutes after local midnight.
     */
    private static function localDateTime(CarbonImmutable $date, int $minutes): string
    {
        return sprintf('%s %02d:%02d', $date->format('Y-m-d'), intdiv($minutes, num2: 60), $minutes % 60);
    }
}
