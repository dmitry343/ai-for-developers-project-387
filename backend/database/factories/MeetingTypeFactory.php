<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\MeetingType;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<MeetingType>
 */
class MeetingTypeFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'id' => fake()->unique()->slug(3),
            'name' => fake()->sentence(3),
            'description' => fake()->optional()->paragraph(),
            'duration_minutes' => fake()->randomElement([15, 30, 45, 60, 90]),
        ];
    }
}
