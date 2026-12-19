<?php

declare(strict_types=1);

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Validator;
use Pest\TestSuite;
use PHPUnit\Framework\Assert;
use Studio\Gesso\Spec\OpenApiSpecLoader;
use Symfony\Component\HttpFoundation\Response;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| Feature tests run on Tests\TestCase: every request and response is checked against
| api/openapi.yaml by Gesso (gesso.php), on a fresh in-memory SQLite database.
|
*/

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
*/

/**
 * The running Feature test, typed: Mago cannot see that `$this` in a Pest closure is a Tests\TestCase.
 */
function current_test(): TestCase
{
    $test = TestSuite::getInstance()->test;
    if (! $test instanceof TestCase) {
        throw new LogicException('current_test() is available only inside a Feature test.');
    }

    return $test;
}

/**
 * Checks a response that no contract operation declares (unknown path, unsupported method,
 * failure of a route outside the contract) against the shared `Error` schema of api/openapi.yaml.
 *
 * @param  TestResponse<Response>  $response
 */
function assert_matches_error_schema(TestResponse $response): void
{
    Assert::assertSame('application/json', $response->headers->get('Content-Type'));

    // Gesso's loader returns the contract with every $ref resolved; the schema points into it.
    /** @var stdClass $contract */
    $contract = json_decode(
        json_encode(OpenApiSpecLoader::load('openapi'), JSON_THROW_ON_ERROR),
        flags: JSON_THROW_ON_ERROR,
    );
    $errorSchema = (object) [
        '$schema' => 'https://json-schema.org/draft/2020-12/schema',
        '$ref' => '#/components/schemas/Error',
        'components' => $contract->components,
    ];

    $error = (new Validator)
        ->validate(json_decode((string) $response->getContent(), flags: JSON_THROW_ON_ERROR), $errorSchema)
        ->error();

    Assert::assertNull(
        $error,
        'Response does not match the Error schema: '
            .json_encode($error === null ? [] : (new ErrorFormatter)->format($error), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
    );
}
