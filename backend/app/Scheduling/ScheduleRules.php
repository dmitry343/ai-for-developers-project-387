<?php

declare(strict_types=1);

namespace App\Scheduling;

use Carbon\CarbonImmutable;
use DateTimeZone;

/**
 * Правила расписания from config/calendar.php: Часовой пояс Владельца, Рабочее время and Шаг начала.
 * Only valid rules can be constructed; fromConfig() names the CALENDAR_* variable that is wrong.
 */
final readonly class ScheduleRules
{
    /**
     * @param  string  $timeZone  IANA name of the owner time zone
     * @param  list<int>  $workingDays  ISO days of the week, 1 = Monday … 7 = Sunday, ascending
     * @param  int  $workdayStartMinutes  start of the workday, minutes after local midnight
     * @param  int  $workdayEndMinutes  end of the workday, minutes after local midnight, later than the start
     */
    private function __construct(
        public string $timeZone,
        public array $workingDays,
        public int $workdayStartMinutes,
        public int $workdayEndMinutes,
        public int $startStepMinutes,
    ) {}

    /**
     * @param  array<array-key, mixed>  $config  the `calendar` config: values as read from the environment
     *
     * @throws InvalidScheduleConfiguration
     */
    public static function fromConfig(array $config): self
    {
        $workdayStart = self::minutesOfDay($config['workday_start'] ?? null, 'CALENDAR_WORKDAY_START');
        $workdayEnd = self::minutesOfDay($config['workday_end'] ?? null, 'CALENDAR_WORKDAY_END');
        if ($workdayStart >= $workdayEnd) {
            throw InvalidScheduleConfiguration::because(
                'CALENDAR_WORKDAY_START',
                'must be earlier than CALENDAR_WORKDAY_END ('.(string) $config['workday_end'].') on the same day',
                $config['workday_start'],
            );
        }

        return new self(
            self::timeZone($config['timezone'] ?? null),
            self::workingDays($config['working_days'] ?? null),
            $workdayStart,
            $workdayEnd,
            self::startStep($config['start_step_minutes'] ?? null),
        );
    }

    /**
     * Окно бронирования at the given moment: today and the next 13 days in the owner time zone.
     */
    public function bookingWindowAt(CarbonImmutable $now): BookingWindow
    {
        $today = $now->setTimezone($this->timeZone)->startOfDay();

        return new BookingWindow($today, $today->addDays(BookingWindow::DAYS)->startOfDay());
    }

    private static function timeZone(mixed $value): string
    {
        if (! is_string($value) || ! in_array($value, DateTimeZone::listIdentifiers(), strict: true)) {
            throw InvalidScheduleConfiguration::because(
                'CALENDAR_TIMEZONE',
                'must be an IANA time zone name such as Europe/Moscow',
                $value,
            );
        }

        return $value;
    }

    /**
     * @return list<int>
     */
    private static function workingDays(mixed $value): array
    {
        if (! is_string($value) || preg_match('/^\s*[1-7]\s*(,\s*[1-7]\s*)*$/', $value) !== 1) {
            throw InvalidScheduleConfiguration::because(
                'CALENDAR_WORKING_DAYS',
                'must be a comma-separated list of ISO days of the week from 1 (Monday) to 7 (Sunday), such as 1,2,3,4,5',
                $value,
            );
        }

        $days = array_values(array_unique(array_map(intval(...), explode(',', $value))));
        sort($days);

        return $days;
    }

    private static function minutesOfDay(mixed $value, string $variable): int
    {
        $matches = [];
        if (! is_string($value) || preg_match('/^([01]\d|2[0-3]):([0-5]\d)$/', $value, $matches) !== 1) {
            throw InvalidScheduleConfiguration::because($variable, 'must be a time of day in the HH:MM format, such as 09:00', $value);
        }

        return ((int) $matches[1] * 60) + (int) $matches[2];
    }

    private static function startStep(mixed $value): int
    {
        $step = is_string($value) && preg_match('/^\d+$/', $value) === 1 ? (int) $value : 0;
        if ($step <= 0) {
            throw InvalidScheduleConfiguration::because(
                'CALENDAR_START_STEP_MINUTES',
                'must be a whole number of minutes greater than 0, such as 30',
                $value,
            );
        }

        return $step;
    }
}
