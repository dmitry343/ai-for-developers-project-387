<?php

declare(strict_types=1);

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Studio\Gesso\Laravel\ValidatesOpenApiSchema;

abstract class TestCase extends BaseTestCase
{
    /*
     * Every request and response of an HTTP test is checked against api/openapi.yaml (see gesso.php).
     * Tests of intentionally invalid requests call withoutRequestValidation(); responses are always checked.
     * Responses that no contract operation declares are checked with assert_matches_error_schema() (tests/Pest.php).
     */
    use ValidatesOpenApiSchema;
}
