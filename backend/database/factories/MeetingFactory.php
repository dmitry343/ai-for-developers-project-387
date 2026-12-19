<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\Meeting;
use App\Models\MeetingType;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Meeting>
 */
class MeetingFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $start = CarbonImmutable::now()->addDays(fake()->numberBetween(1, 13))->startOfHour();

        return [
            'meeting_type_id' => MeetingType::factory(),
            'starts_at' => $start,
            'ends_at' => $start->addMinutes(30),
            'guest_name' => fake()->name(),
            'guest_email' => fake()->safeEmail(),
            'guest_comment' => fake()->optional()->sentence(),
        ];
    }

    /**
     * A meeting of [start, end) given as ISO 8601 moments with any offset.
     */
    public function between(string $start, string $end): static
    {
        return $this->state([
            'starts_at' => CarbonImmutable::parse($start),
            'ends_at' => CarbonImmutable::parse($end),
        ]);
    }
}
