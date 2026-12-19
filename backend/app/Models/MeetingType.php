<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\MeetingTypeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Тип встречи: the template guests book. Never updated or deleted after creation.
 *
 * The table's own primary key `seq` only keeps insertion order; Eloquent addresses rows by the
 * public string `id`.
 *
 * @property string $id
 * @property string $name
 * @property string|null $description
 * @property int $duration_minutes
 */
#[Fillable(['id', 'name', 'description', 'duration_minutes'])]
#[Hidden(['seq'])]
class MeetingType extends Model
{
    /** @use HasFactory<MeetingTypeFactory> */
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    /**
     * Meeting types in creation order, oldest first.
     *
     * @return Builder<static>
     */
    public static function inCatalogOrder(): Builder
    {
        return static::query()->orderBy('seq');
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'duration_minutes' => 'integer',
        ];
    }
}
