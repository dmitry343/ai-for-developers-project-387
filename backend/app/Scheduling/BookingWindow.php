<?php

declare(strict_types=1);

namespace App\Scheduling;

use Carbon\CarbonImmutable;

/**
 * Окно бронирования: from midnight of today to midnight after the 14th day, both in the owner time zone.
 */
final readonly class BookingWindow
{
    public const int DAYS = 14;

    public function __construct(
        public CarbonImmutable $start,
        public CarbonImmutable $end,
    ) {}
}
