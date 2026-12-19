<?php

declare(strict_types=1);

namespace App\Providers;

use App\Scheduling\ScheduleRules;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(
            ScheduleRules::class,
            static fn (): ScheduleRules => ScheduleRules::fromConfig(config()->array('calendar')),
        );
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Invalid CALENDAR_* variables stop the application at start, not at the first Бронирование.
        $this->app->make(ScheduleRules::class);
    }
}
