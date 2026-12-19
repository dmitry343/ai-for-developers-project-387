<?php

declare(strict_types=1);

/*
 * Gesso checks every request and response of the Feature tests against the API contract
 * api/openapi.yaml, generated from api/main.tsp (docs/adr/0006-gesso-openapi-validation-in-pest.md).
 * Read by the PHPUnit extension registered in phpunit.xml and by Gesso's Laravel service provider.
 */
return [
    'spec' => [
        'base_path' => __DIR__.'/../api',
        'default' => 'openapi',
        'names' => ['openapi'],
        // Contract paths already start with /api.
        'strip_prefixes' => [],
    ],
    'validation' => [
        // Gesso skips 5xx bodies by default; the contract describes them, so they are checked too.
        'skip_response_codes' => [],
    ],
    'laravel' => [
        'auto_assert' => true,
        'auto_validate_request' => true,
    ],
];
