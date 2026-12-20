<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Body of operation `createMeeting` (model `CreateMeetingRequest` of api/main.tsp). Strings arrive trimmed
 * and an empty string as null (Laravel's global TrimStrings and ConvertEmptyStringsToNull middleware).
 * Messages: lang/ru/validation.php.
 */
final class CreateMeetingRequest extends FormRequest
{
    /**
     * ISO 8601 date and time with a mandatory offset: `Z` or `±HH:MM`; seconds and fractions optional.
     */
    private const string START_FORMAT = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/';

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'start' => ['bail', 'required', 'string', 'regex:'.self::START_FORMAT, 'date'],
            'guestName' => ['required', 'string', 'max:100'],
            'guestEmail' => ['bail', 'required', 'string', 'max:254', 'email:rfc'],
            'guestTopic' => ['bail', 'required', 'string', 'min:1', 'max:100'],
            'guestComment' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function start(): CarbonImmutable
    {
        return CarbonImmutable::parse($this->string('start')->toString());
    }

    public function guestName(): string
    {
        return $this->string('guestName')->toString();
    }

    public function guestEmail(): string
    {
        return $this->string('guestEmail')->toString();
    }

    public function guestTopic(): string
    {
        return $this->string('guestTopic')->toString();
    }

    public function guestComment(): ?string
    {
        return $this->filled('guestComment') ? $this->string('guestComment')->toString() : null;
    }
}
