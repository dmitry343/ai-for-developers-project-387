<?php

declare(strict_types=1);

namespace App\Http;

use App\Scheduling\SlotUnavailable;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use PDOException;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

/**
 * Renders every exception under /api as the `Error` model of api/main.tsp: `{code, message, errors?}`,
 * always JSON whatever the `Accept` header. Anything unrecognised is a 500 `internal_error` whose details
 * go to the log only (Laravel reports the exception before rendering).
 *
 * Registered in bootstrap/app.php. A new error of an operation gets its own arm in the `match`.
 */
final class ApiErrorRenderer
{
    private const int SQLITE_BUSY = 5;

    public function __invoke(Throwable $exception, Request $request): ?JsonResponse
    {
        if (! $request->is('api/*') || $exception instanceof HttpResponseException) {
            return null;
        }

        return match (true) {
            $exception instanceof ValidationException => self::error(
                ErrorCode::ValidationFailed,
                422,
                'Проверьте введённые данные.',
                errors: $exception->errors(),
            ),
            // Also an unknown model: Laravel turns ModelNotFoundException into NotFoundHttpException first.
            $exception instanceof NotFoundHttpException => self::error(ErrorCode::NotFound, 404, 'Ресурс не найден.'),
            $exception instanceof MethodNotAllowedHttpException => self::error(
                ErrorCode::MethodNotAllowed,
                405,
                'Метод не поддерживается для этого адреса.',
                headers: $exception->getHeaders(),
            ),
            $exception instanceof SlotUnavailable => self::error(
                ErrorCode::SlotUnavailable,
                409,
                'Это время уже недоступно. Выберите другое время.',
            ),
            // docs/adr/0002: SQLITE_BUSY after busy_timeout is a temporary failure, never a conflict.
            self::isDatabaseBusy($exception) => self::error(
                ErrorCode::ServiceUnavailable,
                503,
                'Сервис временно занят. Повторите запрос.',
                headers: ['Retry-After' => '1'],
            ),
            default => self::error(ErrorCode::InternalError, 500, 'Внутренняя ошибка сервера.'),
        };
    }

    /**
     * Whether SQLite answered SQLITE_BUSY (`database is locked`) once busy_timeout had passed: PDO's own
     * exception, as BEGIN IMMEDIATE throws it, or wrapped in a QueryException by any other statement.
     */
    private static function isDatabaseBusy(Throwable $exception): bool
    {
        for ($cause = $exception; $cause !== null; $cause = $cause->getPrevious()) {
            if ($cause instanceof PDOException && self::isBusyCode($cause->errorInfo[1] ?? null)) {
                return true;
            }
        }

        return false;
    }

    /**
     * The driver code of PDO's errorInfo; its low byte is the primary result code, so extended codes such
     * as SQLITE_BUSY_SNAPSHOT count too.
     */
    private static function isBusyCode(mixed $code): bool
    {
        return is_int($code) && ($code & 0xFF) === self::SQLITE_BUSY;
    }

    /**
     * @param  array<array-key, mixed>  $errors  messages per request field, only for `validation_failed`
     * @param  array<array-key, mixed>  $headers
     */
    private static function error(
        ErrorCode $code,
        int $status,
        string $message,
        array $errors = [],
        array $headers = [],
    ): JsonResponse {
        $body = ['code' => $code->value, 'message' => $message];
        if ($errors !== []) {
            $body['errors'] = $errors;
        }

        return new JsonResponse($body, $status, $headers, JSON_UNESCAPED_UNICODE);
    }
}
