<?php

declare(strict_types=1);

/*
 * One guest of tests/Feature/ConcurrentBookingTest.php: a separate PHP process with its own connection to
 * the database file of DB_DATABASE. Boots the application, reports it is ready, waits for the barrier,
 * sends one Бронирование through the HTTP kernel and prints `{"status": …, "body": …}`.
 *
 * Usage: php tests/Concurrency/book-meeting.php <meetingTypeId> <start> <guestName> <barrierDirectory>
 */

use Illuminate\Contracts\Http\Kernel;
use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

require __DIR__.'/../../vendor/autoload.php';

$arguments = $argv ?? [];
if (count($arguments) !== 5) {
    fwrite(STDERR, data: "Usage: php tests/Concurrency/book-meeting.php <meetingTypeId> <start> <guestName> <barrierDirectory>\n");
    exit(2);
}
[, $meetingTypeId, $start, $guestName, $barrier] = $arguments;

/** @var Application $app */
$app = require __DIR__.'/../../bootstrap/app.php';
$kernel = $app->make(Kernel::class);
$kernel->bootstrap();

$request = Request::create(
    "/api/meeting-types/{$meetingTypeId}/meetings",
    method: 'POST',
    server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
    content: json_encode(
        ['start' => $start, 'guestName' => $guestName, 'guestEmail' => 'guest@example.com', 'guestTopic' => 'Обсуждение задачи'],
        JSON_THROW_ON_ERROR,
    ),
);

touch("{$barrier}/ready-".bin2hex(random_bytes(8)));
while (! file_exists("{$barrier}/go")) {
    usleep(500);
}

$response = $kernel->handle($request);
echo json_encode(
    ['status' => $response->getStatusCode(), 'body' => json_decode((string) $response->getContent())],
    JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE,
);
$kernel->terminate($request, $response);
