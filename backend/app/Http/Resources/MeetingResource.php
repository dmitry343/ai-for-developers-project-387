<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Meeting;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Model `Meeting` of api/main.tsp: moments with the offset of the owner time zone.
 *
 * @mixin Meeting
 */
final class MeetingResource extends JsonResource
{
    /**
     * @param  string  $ownerTimeZone  IANA name of the owner time zone (App\Scheduling\ScheduleRules::$timeZone)
     */
    public function __construct(Meeting $meeting, private readonly string $ownerTimeZone)
    {
        parent::__construct($meeting);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'meetingType' => [
                'id' => $this->meetingType->id,
                'name' => $this->meetingType->name,
            ],
            'start' => $this->starts_at->setTimezone($this->ownerTimeZone)->toIso8601String(),
            'end' => $this->ends_at->setTimezone($this->ownerTimeZone)->toIso8601String(),
            'guestName' => $this->guest_name,
            'guestEmail' => $this->guest_email,
            'guestTopic' => $this->guest_topic,
            'guestComment' => $this->guest_comment,
        ];
    }
}
