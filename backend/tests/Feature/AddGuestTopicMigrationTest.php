<?php

declare(strict_types=1);

use App\Models\Meeting;
use App\Models\MeetingType;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

use function Pest\Laravel\getJson;
use function Pest\Laravel\travelTo;

/*
 * The add_guest_topic_to_meetings_table migration is additive: an existing meeting keeps its data,
 * gets guestTopic: null and stays protected by the no-overlap triggers.
 */

test('the topic migration keeps existing meetings, gives them null and preserves the overlap triggers', function () {
    MeetingType::factory()->create(['id' => 'intro', 'name' => 'Знакомство', 'duration_minutes' => 30]);
    travelTo(new DateTimeImmutable('2026-12-07T07:15:00Z'));

    // Pre-migration schema with one historical meeting written before the topic existed.
    DB::statement('ALTER TABLE meetings DROP COLUMN guest_topic');
    DB::table('migrations')
        ->where('migration', '2026_12_20_193106_add_guest_topic_to_meetings_table')
        ->delete();
    expect(Schema::hasColumn('meetings', 'guest_topic'))->toBeFalse();
    $now = now();
    DB::table('meetings')->insert([
        'id' => '01kc0q3t9v6s8w2y4a5b7c9d1e',
        'meeting_type_id' => 'intro',
        'starts_at' => '2026-12-07 08:00:00',
        'ends_at' => '2026-12-07 08:30:00',
        'guest_name' => 'Анна Иванова',
        'guest_email' => 'anna@example.com',
        'guest_comment' => 'Старый комментарий',
        'created_at' => $now,
        'updated_at' => $now,
    ]);

    expect(Artisan::call('migrate', ['--force' => true]))->toBe(0);

    expect(Schema::hasColumn('meetings', 'guest_topic'))->toBeTrue();
    $meeting = Meeting::query()->findOrFail('01kc0q3t9v6s8w2y4a5b7c9d1e');
    expect($meeting->guest_topic)->toBeNull()
        ->and($meeting->guest_name)->toBe('Анна Иванова')
        ->and($meeting->guest_comment)->toBe('Старый комментарий');

    getJson('/api/meetings')
        ->assertOk()
        ->assertJsonPath('items.0.guestTopic', null)
        ->assertJsonPath('items.0.guestComment', 'Старый комментарий');

    $overlap = Meeting::factory()->historical()->makeOne([
        'meeting_type_id' => 'intro',
        'starts_at' => new DateTimeImmutable('2026-12-07T11:00:00+03:00'),
        'ends_at' => new DateTimeImmutable('2026-12-07T11:30:00+03:00'),
    ]);
    expect($overlap->save(...))->toThrow(QueryException::class, Meeting::OVERLAP_MARKER);
});
