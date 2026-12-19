<?php

declare(strict_types=1);

test('the application returns a successful response', function () {
    // Laravel's own web page is outside the API contract, so Gesso does not check it.
    current_test()->withoutValidation()->get('/')->assertOk();
});
