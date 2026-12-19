<?php

declare(strict_types=1);

namespace App\Http;

/**
 * Enum `ErrorCode` of api/main.tsp: the `code` of every error response under /api.
 */
enum ErrorCode: string
{
    case ValidationFailed = 'validation_failed';
    case NotFound = 'not_found';
    case MethodNotAllowed = 'method_not_allowed';
    case SlotUnavailable = 'slot_unavailable';
    case ServiceUnavailable = 'service_unavailable';
    case InternalError = 'internal_error';
}
