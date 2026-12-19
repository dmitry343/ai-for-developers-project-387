<?php

declare(strict_types=1);

use Illuminate\Testing\TestResponse;

use function Pest\Laravel\getJson;

/*
 * The frontend and the API share one origin (docs/adr/0004-spa-frontend-single-frankenphp-process.md): the API
 * sends no CORS headers, so a page of another origin cannot read its answers.
 */

function assert_no_cors_headers(TestResponse $response): void
{
    expect(preg_grep('/^access-control-/', array_keys($response->headers->all())))->toBeEmpty();
}

test('an API answer to a request from another origin carries no CORS headers', function () {
    $response = getJson('/api/meeting-types', ['Origin' => 'https://other.example']);

    $response->assertOk();
    assert_no_cors_headers($response);
});

test('a CORS preflight to the API is not answered with CORS headers', function () {
    $response = current_test()->withoutValidation()->call('OPTIONS', '/api/meeting-types', server: [
        'HTTP_ORIGIN' => 'https://other.example',
        'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
        'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'content-type',
    ]);

    assert_no_cors_headers($response);
});
