<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Правила расписания
|--------------------------------------------------------------------------
|
| Часовой пояс Владельца, Рабочее время and Шаг начала (see GLOSSARY.md). Values are kept as read from
| the environment; App\Scheduling\ScheduleRules validates them while the application boots, so an
| invalid value stops the app with an error naming the variable. The booking window is fixed at 14 days.
|
*/

return [
    // IANA name of the owner time zone.
    'timezone' => env('CALENDAR_TIMEZONE', 'Europe/Moscow'),

    // ISO days of the week, comma-separated: 1 = Monday … 7 = Sunday.
    'working_days' => (string) env('CALENDAR_WORKING_DAYS', '1,2,3,4,5'),

    // Workday hours in HH:MM, the same on every working day; the start is earlier than the end.
    'workday_start' => (string) env('CALENDAR_WORKDAY_START', '09:00'),
    'workday_end' => (string) env('CALENDAR_WORKDAY_END', '18:00'),

    // Minutes between possible meeting starts, counted from the start of the workday.
    'start_step_minutes' => (string) env('CALENDAR_START_STEP_MINUTES', '30'),
];
