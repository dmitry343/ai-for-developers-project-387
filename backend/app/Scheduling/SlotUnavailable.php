<?php

declare(strict_types=1);

namespace App\Scheduling;

use RuntimeException;

/**
 * Бронирование conflict: the requested start is not among the free slots at the moment of the request,
 * whatever the reason (taken, passed, outside the booking window, off the grid, outside Рабочее время).
 * Says nothing about other meetings.
 */
final class SlotUnavailable extends RuntimeException {}
