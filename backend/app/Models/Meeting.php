<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Casts\UtcDateTime;
use App\Scheduling\BusyInterval;
use Carbon\CarbonImmutable;
use Database\Factories\MeetingFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\QueryException;

/**
 * Встреча: the interval [starts_at, ends_at) a guest booked for a meeting type. Meetings never overlap;
 * the triggers of the `meetings` table reject an overlapping row on any write.
 *
 * @property string $id
 * @property string $meeting_type_id
 * @property CarbonImmutable $starts_at
 * @property CarbonImmutable $ends_at
 * @property string $guest_name
 * @property string $guest_email
 * @property string|null $guest_topic
 * @property string|null $guest_comment
 * @property-read MeetingType $meetingType
 */
#[Fillable(['meeting_type_id', 'starts_at', 'ends_at', 'guest_name', 'guest_email', 'guest_topic', 'guest_comment'])]
class Meeting extends Model
{
    /** @use HasFactory<MeetingFactory> */
    use HasFactory;

    use HasUlids;

    /**
     * Message of `RAISE(ABORT, ...)` in the no-overlap triggers of the meetings migration.
     */
    public const string OVERLAP_MARKER = 'calendar_meetings_overlap';

    /**
     * Whether a failed write was rejected by a no-overlap trigger.
     */
    public static function isOverlapRejection(QueryException $exception): bool
    {
        return str_contains($exception->getMessage(), self::OVERLAP_MARKER);
    }

    /**
     * The time taken by every meeting of any type that overlaps [start, end).
     *
     * @return list<BusyInterval>
     */
    public static function busyIntervalsBetween(CarbonImmutable $start, CarbonImmutable $end): array
    {
        return array_values(static::query()
            ->where('ends_at', '>', UtcDateTime::format($start))
            ->where('starts_at', '<', UtcDateTime::format($end))
            ->get(['starts_at', 'ends_at'])
            ->map(static fn (Meeting $meeting): BusyInterval => new BusyInterval($meeting->starts_at, $meeting->ends_at))
            ->all());
    }

    /**
     * Предстоящие встречи at a moment: every meeting whose end is later, of any type, earliest start first.
     *
     * @return Builder<static>
     */
    public static function upcomingAt(CarbonImmutable $now): Builder
    {
        return static::query()
            ->with('meetingType')
            ->where('ends_at', '>', UtcDateTime::format($now))
            ->orderBy('starts_at');
    }

    /**
     * @return BelongsTo<MeetingType, $this>
     */
    public function meetingType(): BelongsTo
    {
        return $this->belongsTo(MeetingType::class);
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'starts_at' => UtcDateTime::class,
            'ends_at' => UtcDateTime::class,
        ];
    }
}
