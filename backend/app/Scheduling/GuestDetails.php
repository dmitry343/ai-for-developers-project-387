<?php

declare(strict_types=1);

namespace App\Scheduling;

/**
 * Guest data of a Бронирование: name, email, required topic and optional comment.
 */
final readonly class GuestDetails
{
    public function __construct(
        public string $name,
        public string $email,
        public string $topic,
        public ?string $comment,
    ) {}
}
