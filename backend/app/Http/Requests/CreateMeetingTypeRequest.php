<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Body of operation `createMeetingType` (model `CreateMeetingTypeRequest` of api/main.tsp). Strings arrive
 * trimmed and an empty string as null (Laravel's global TrimStrings and ConvertEmptyStringsToNull
 * middleware). Messages: lang/ru/validation.php.
 */
final class CreateMeetingTypeRequest extends FormRequest
{
    /**
     * Lower-case Latin letters and digits, single hyphens only between them.
     */
    private const string ID_FORMAT = '/^[a-z0-9]+(-[a-z0-9]+)*$/';

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'id' => ['bail', 'required', 'string', 'min:3', 'max:64', 'regex:'.self::ID_FORMAT, 'unique:meeting_types,id'],
            'name' => ['required', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:1000'],
            'durationMinutes' => ['bail', 'required', 'integer:strict', 'between:5,720'],
        ];
    }

    /**
     * @return array{id: string, name: string, description: string|null, duration_minutes: int}
     */
    public function attributesOfMeetingType(): array
    {
        return [
            'id' => $this->string('id')->toString(),
            'name' => $this->string('name')->toString(),
            'description' => $this->filled('description') ? $this->string('description')->toString() : null,
            'duration_minutes' => $this->integer('durationMinutes'),
        ];
    }
}
