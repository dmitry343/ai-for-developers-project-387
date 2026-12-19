<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;

use function Pest\Laravel\getJson;

/*
 * Errors under /api that no contract operation declares: their envelope is checked against the shared
 * Error schema of api/openapi.yaml (docs/adr/0006-gesso-openapi-validation-in-pest.md).
 */

$acceptHeaders = ['application/json', 'text/html', '*/*'];

test('an unknown path under /api answers 404 not_found as JSON', function (string $accept) {
    $response = current_test()->withoutValidation()
        ->get('/api/no-such-route', ['Accept' => $accept]);

    $response->assertNotFound()
        ->assertHeader('Content-Type', 'application/json')
        ->assertJsonPath('code', 'not_found');
    assert_matches_error_schema($response);
})->with($acceptHeaders);

test('an unsupported method on a known /api path answers 405 method_not_allowed with Allow', function (string $accept) {
    $response = current_test()->withoutValidation()
        ->delete('/api/meeting-types', [], ['Accept' => $accept]);

    $response->assertMethodNotAllowed()
        ->assertHeader('Content-Type', 'application/json')
        ->assertJsonPath('code', 'method_not_allowed');
    expect(explode(', ', (string) $response->headers->get('Allow')))->toContain('GET');
    assert_matches_error_schema($response);
})->with($acceptHeaders);

test('an unexpected exception under /api answers 500 internal_error without details', function (string $accept) {
    config(['app.debug' => true]);
    Route::get('/api/test-failure', fn () => throw new RuntimeException('secret detail'));

    $response = current_test()->withoutValidation()
        ->get('/api/test-failure', ['Accept' => $accept]);

    $response->assertInternalServerError()
        ->assertHeader('Content-Type', 'application/json')
        ->assertJsonPath('code', 'internal_error')
        ->assertDontSee('secret detail')
        ->assertDontSee('RuntimeException');
    assert_matches_error_schema($response);
})->with($acceptHeaders);

test('a validation failure under /api answers 422 validation_failed with errors per field', function () {
    Route::post('/api/test-validation', fn () => request()->validate(['name' => ['required']]));

    $response = current_test()->withoutValidation()->postJson('/api/test-validation', []);

    $response->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonStructure(['errors' => ['name' => [0]]]);
    assert_matches_error_schema($response);
});

test('a 500 of a contract operation matches the contract', function () {
    config(['app.debug' => true]);
    Schema::drop('meeting_types');

    getJson('/api/meeting-types')
        ->assertInternalServerError()
        ->assertJsonPath('code', 'internal_error');
});
