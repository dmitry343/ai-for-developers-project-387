<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\MeetingType;
use App\Scheduling\CurrentFreeSlots;
use App\Scheduling\ScheduleRules;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

/**
 * GET /api/meeting-types/{meetingTypeId}/slots: operation `listSlots` of api/main.tsp.
 */
final class FreeSlotsController extends Controller
{
    public function __invoke(MeetingType $meetingType, ScheduleRules $rules): JsonResponse
    {
        $free = CurrentFreeSlots::of($meetingType, $rules);
        $window = $free->window;

        return response()->json([
            'slots' => array_map(static fn (CarbonImmutable $slot): string => $slot->toIso8601String(), $free->slots),
            'bookingWindow' => [
                'start' => $window->start->toIso8601String(),
                'end' => $window->end->toIso8601String(),
            ],
            'ownerTimeZone' => $rules->timeZone,
        ], options: JSON_UNESCAPED_UNICODE);
    }
}
