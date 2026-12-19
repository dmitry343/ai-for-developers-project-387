<?php

declare(strict_types=1);

namespace App\Scheduling;

use Carbon\CarbonImmutable;

/**
 * Time taken by an existing Встреча of any Тип встречи: the half-open interval [start, end).
 * Instants of any offset compare correctly.
 */
final readonly class BusyInterval
{
    public function __construct(
        public CarbonImmutable $start,
        public CarbonImmutable $end,
    ) {}

    /**
     * Whether [start, end) overlaps this interval; touching ends do not overlap.
     */
    public function overlaps(CarbonImmutable $start, CarbonImmutable $end): bool
    {
        return $start->lessThan($this->end) && $end->greaterThan($this->start);
    }
}
