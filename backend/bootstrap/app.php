<?php

declare(strict_types=1);

use App\Http\ApiErrorRenderer;
use App\Scheduling\SlotUnavailable;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\HandleCors;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // The frontend and the API share one origin (docs/adr/0004-spa-frontend-single-frankenphp-process.md):
        // no CORS headers, so a page of another origin cannot read the API's answers.
        $middleware->remove(HandleCors::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Under /api every error is the contract's Error JSON, whatever the Accept header.
        $exceptions->render(new ApiErrorRenderer);
        // A taken slot is an expected answer (409), not a failure worth a log entry.
        $exceptions->dontReport(SlotUnavailable::class);
    })->create();
