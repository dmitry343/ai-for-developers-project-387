<?php

declare(strict_types=1);

use App\Http\Controllers\FreeSlotsController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\MeetingController;
use App\Http\Controllers\MeetingTypeController;
use Illuminate\Support\Facades\Route;

// Every route here follows the contract in api/main.tsp. Errors are rendered by App\Http\ApiErrorRenderer.
Route::get('/health', HealthController::class)->name('api.health');

Route::get('/meeting-types', [MeetingTypeController::class, 'index'])->name('api.meeting-types.index');
// The owner section is open without authorization: a known limitation, see README.
Route::post('/meeting-types', [MeetingTypeController::class, 'store'])->name('api.meeting-types.store');
// {meetingType} is the public string id; an unknown one is a 404 `not_found` (ModelNotFoundException).
Route::get('/meeting-types/{meetingType}', [MeetingTypeController::class, 'show'])->name('api.meeting-types.show');
Route::get('/meeting-types/{meetingType}/slots', FreeSlotsController::class)->name('api.meeting-types.slots');
Route::post('/meeting-types/{meetingType}/meetings', [MeetingController::class, 'store'])->name('api.meetings.store');
Route::get('/meetings', [MeetingController::class, 'index'])->name('api.meetings.index');
