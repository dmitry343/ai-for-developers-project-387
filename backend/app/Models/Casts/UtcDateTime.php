<?php

declare(strict_types=1);

namespace App\Models\Casts;

use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;
use InvalidArgumentException;

/**
 * A moment stored in UTC as `Y-m-d H:i:s`, whatever offset it was given with: one format for every row,
 * so the text comparisons of queries and of the no-overlap triggers compare moments.
 *
 * @implements CastsAttributes<CarbonImmutable, DateTimeInterface>
 */
final class UtcDateTime implements CastsAttributes
{
    public const string FORMAT = 'Y-m-d H:i:s';

    /**
     * The stored text of a moment; also for query bindings.
     */
    public static function format(DateTimeInterface $moment): string
    {
        return CarbonImmutable::instance($moment)->utc()->format(self::FORMAT);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function get(Model $model, string $key, mixed $value, array $attributes): ?CarbonImmutable
    {
        if ($value === null) {
            return null;
        }
        if (! is_string($value)) {
            throw new InvalidArgumentException("The stored moment {$key} must be a string.");
        }

        $moment = CarbonImmutable::createFromFormat(self::FORMAT, $value, 'UTC');

        return $moment instanceof CarbonImmutable ? $moment : null;
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        return $value === null ? null : self::format($value);
    }
}
