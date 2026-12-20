<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Meeting;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;

/**
 * A historical Встреча without a topic (`guestTopic: null`) in the e2e database: the regular booking
 * path cannot create one, and the owner's list must keep showing it without a topic block.
 *
 * Used by `php artisan e2e:prepare` for the local e2e stack and by scripts/docker-e2e.sh inside the
 * container, so both runs have the same real test data. Idempotent: the fixed id is inserted once.
 */
class E2eHistoricalMeetingSeeder extends Seeder
{
    public const string ID = '01kc0q3t9v6s8w2y4a5b7c9d1e';

    public const string GUEST_NAME = 'Гость исторической встречи';

    public const string GUEST_EMAIL = 'historical@example.com';

    public const string GUEST_COMMENT = 'Комментарий исторической встречи';

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        if (Meeting::query()->whereKey(self::ID)->exists()) {
            return;
        }

        $start = CarbonImmutable::now('UTC')->addDays(20)->setTime(10, 0);

        $meeting = new Meeting;
        $meeting->forceFill([
            'id' => self::ID,
            'meeting_type_id' => 'intro',
            'starts_at' => $start,
            'ends_at' => $start->addMinutes(30),
            'guest_name' => self::GUEST_NAME,
            'guest_email' => self::GUEST_EMAIL,
            'guest_topic' => null,
            'guest_comment' => self::GUEST_COMMENT,
        ])->save();
    }
}
