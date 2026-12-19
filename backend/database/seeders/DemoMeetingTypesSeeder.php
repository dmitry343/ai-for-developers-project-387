<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\MeetingType;
use Illuminate\Database\Seeder;

/**
 * Demo meeting types «Знакомство» and «Консультация», so the catalog is never empty.
 *
 * Idempotent: an existing meeting type with a demo id is left as is, never duplicated or overwritten.
 * Used by `composer setup`, `php artisan e2e:prepare` and the Docker entrypoint.
 */
class DemoMeetingTypesSeeder extends Seeder
{
    /**
     * In catalog order.
     *
     * @var list<array{id: string, name: string, description: string, duration_minutes: int}>
     */
    private const array DEMO_MEETING_TYPES = [
        [
            'id' => 'intro',
            'name' => 'Знакомство',
            'description' => 'Короткий звонок, чтобы познакомиться и обсудить задачу',
            'duration_minutes' => 30,
        ],
        [
            'id' => 'consultation',
            'name' => 'Консультация',
            'description' => 'Подробный разбор вашего вопроса',
            'duration_minutes' => 60,
        ],
    ];

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $now = now();

        foreach (self::DEMO_MEETING_TYPES as $meetingType) {
            // One row at a time keeps the catalog order intro → consultation.
            MeetingType::query()->insertOrIgnore([...$meetingType, 'created_at' => $now, 'updated_at' => $now]);
        }
    }
}
