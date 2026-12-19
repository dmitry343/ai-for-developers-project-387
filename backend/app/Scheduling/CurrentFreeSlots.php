<?php

declare(strict_types=1);

namespace App\Scheduling;

use App\Models\Meeting;
use App\Models\MeetingType;
use Carbon\CarbonImmutable;

/**
 * Свободные слоты of a Тип встречи at the moment of the call, for both showing free time (operation
 * `listSlots`) and checking a Бронирование (App\Scheduling\MeetingBooking): one source, no cache. The busy
 * time is that of every Встреча of any Тип встречи (docs/adr/0002-sqlite-everywhere-db-enforced-no-overlap.md).
 */
final readonly class CurrentFreeSlots
{
    /**
     * @param  BookingWindow  $window  Окно бронирования at the moment of the lookup
     * @param  list<CarbonImmutable>  $slots  ascending, in the owner time zone (FreeSlots::compute())
     */
    private function __construct(
        public BookingWindow $window,
        public array $slots,
    ) {}

    public static function of(MeetingType $meetingType, ScheduleRules $rules): self
    {
        $now = CarbonImmutable::now();
        $window = $rules->bookingWindowAt($now);

        return new self($window, FreeSlots::compute(
            $rules,
            $meetingType->duration_minutes,
            $now,
            Meeting::busyIntervalsBetween($window->start, $window->end),
        ));
    }

    /**
     * Whether a meeting may start at this moment, whatever offset it was written with.
     */
    public function contains(CarbonImmutable $start): bool
    {
        foreach ($this->slots as $slot) {
            if ($slot->getTimestamp() === $start->getTimestamp()) {
                return true;
            }
        }

        return false;
    }
}
