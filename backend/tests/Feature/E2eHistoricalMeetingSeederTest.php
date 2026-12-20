<?php

declare(strict_types=1);

use App\Models\Meeting;
use Database\Seeders\DemoMeetingTypesSeeder;
use Database\Seeders\E2eHistoricalMeetingSeeder;

use function Pest\Laravel\seed;

test('the e2e historical meeting seeder creates one upcoming meeting without a topic and is idempotent', function () {
    seed(DemoMeetingTypesSeeder::class);
    seed(E2eHistoricalMeetingSeeder::class);
    seed(E2eHistoricalMeetingSeeder::class);

    $meeting = Meeting::query()->with('meetingType')->sole();

    expect($meeting->id)->toBe(E2eHistoricalMeetingSeeder::ID)
        ->and($meeting->meetingType->id)->toBe('intro')
        ->and($meeting->guest_name)->toBe(E2eHistoricalMeetingSeeder::GUEST_NAME)
        ->and($meeting->guest_email)->toBe(E2eHistoricalMeetingSeeder::GUEST_EMAIL)
        ->and($meeting->guest_topic)->toBeNull()
        ->and($meeting->guest_comment)->toBe(E2eHistoricalMeetingSeeder::GUEST_COMMENT)
        ->and($meeting->starts_at->isFuture())->toBeTrue();
});
