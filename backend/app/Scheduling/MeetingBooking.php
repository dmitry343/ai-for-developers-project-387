<?php

declare(strict_types=1);

namespace App\Scheduling;

use App\Models\Meeting;
use App\Models\MeetingType;
use Carbon\CarbonImmutable;
use Illuminate\Database\ConnectionInterface;
use Illuminate\Database\QueryException;

/**
 * Бронирование (docs/adr/0002-sqlite-everywhere-db-enforced-no-overlap.md): in one IMMEDIATE transaction
 * (config/database.php), read the busy time of every meeting, check that the start is a free slot right
 * now, insert the meeting. Both ways to a conflict end in SlotUnavailable: the check, and the no-overlap
 * trigger of the `meetings` table. Any other database failure, SQLITE_BUSY included, is not a conflict
 * and propagates (App\Http\ApiErrorRenderer).
 */
final readonly class MeetingBooking
{
    public function __construct(
        private ScheduleRules $rules,
        private ConnectionInterface $database,
    ) {}

    /**
     * @throws SlotUnavailable
     */
    public function book(
        MeetingType $meetingType,
        CarbonImmutable $start,
        string $guestName,
        string $guestEmail,
        ?string $guestComment,
    ): Meeting {
        try {
            return $this->database->transaction(function () use ($meetingType, $start, $guestName, $guestEmail, $guestComment): Meeting {
                $this->ensureFreeSlot($meetingType, $start);

                $meeting = new Meeting([
                    'meeting_type_id' => $meetingType->id,
                    'starts_at' => $start,
                    'ends_at' => $start->addMinutes($meetingType->duration_minutes),
                    'guest_name' => $guestName,
                    'guest_email' => $guestEmail,
                    'guest_comment' => $guestComment,
                ]);
                $meeting->save();
                $meeting->setRelation('meetingType', $meetingType);

                return $meeting;
            });
        } catch (QueryException $exception) {
            if (Meeting::isOverlapRejection($exception)) {
                throw new SlotUnavailable(previous: $exception);
            }

            throw $exception;
        }
    }

    /**
     * @throws SlotUnavailable
     */
    private function ensureFreeSlot(MeetingType $meetingType, CarbonImmutable $start): void
    {
        if (! CurrentFreeSlots::of($meetingType, $this->rules)->contains($start)) {
            throw new SlotUnavailable;
        }
    }
}
