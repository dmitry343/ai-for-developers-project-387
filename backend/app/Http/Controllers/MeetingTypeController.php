<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\CreateMeetingTypeRequest;
use App\Http\Resources\MeetingTypeResource;
use App\Models\MeetingType;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;

/**
 * Meeting type operations of api/main.tsp.
 */
final class MeetingTypeController extends Controller
{
    /**
     * GET /api/meeting-types: operation `listMeetingTypes`, the catalog in creation order.
     */
    public function index(): JsonResponse
    {
        return response()->json([
            'items' => MeetingTypeResource::collection(MeetingType::inCatalogOrder()->get()),
        ], options: JSON_UNESCAPED_UNICODE);
    }

    /**
     * GET /api/meeting-types/{meetingTypeId}: operation `getMeetingType`. An unknown id of any format is 404.
     */
    public function show(MeetingType $meetingType): JsonResponse
    {
        // resolve(): the contract's MeetingType is the body itself, without the resource's `data` wrapper.
        return response()->json((new MeetingTypeResource($meetingType))->resolve(), options: JSON_UNESCAPED_UNICODE);
    }

    /**
     * POST /api/meeting-types: operation `createMeetingType`. A taken id is a 422 field error of `id`, also
     * when another request inserts the same id between the validation and the insert.
     */
    public function store(CreateMeetingTypeRequest $request): JsonResponse
    {
        try {
            $meetingType = MeetingType::query()->create($request->attributesOfMeetingType());
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['id' => __('validation.custom.id.unique')]);
        }

        return response()->json(
            (new MeetingTypeResource($meetingType))->resolve($request),
            status: 201,
            options: JSON_UNESCAPED_UNICODE,
        );
    }
}
