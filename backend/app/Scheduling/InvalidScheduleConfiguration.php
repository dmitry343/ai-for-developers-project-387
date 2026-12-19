<?php

declare(strict_types=1);

namespace App\Scheduling;

use RuntimeException;

/**
 * The schedule rules of config/calendar.php (CALENDAR_* variables) are invalid. Thrown while the
 * application boots, so a typo stops the app at start instead of silently breaking Бронирование.
 */
final class InvalidScheduleConfiguration extends RuntimeException
{
    public static function because(string $variable, string $requirement, mixed $value): self
    {
        return new self(sprintf(
            'Invalid calendar configuration: %s %s, got %s. See README, section «Правила расписания».',
            $variable,
            $requirement,
            json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ));
    }
}
