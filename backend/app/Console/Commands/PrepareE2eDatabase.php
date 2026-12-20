<?php

declare(strict_types=1);

namespace App\Console\Commands;

use Database\Seeders\DemoMeetingTypesSeeder;
use Database\Seeders\E2eHistoricalMeetingSeeder;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/**
 * Recreates the SQLite file of the e2e stack (docs/adr/0005-e2e-local-stack-in-check-docker-in-ci.md):
 * an empty file, migrations, demo meeting types and a historical meeting without a topic.
 *
 * Refuses to run unless APP_ENV=e2e and the default connection is SQLite on exactly
 * database/e2e.sqlite, so a developer's own database is never reset. Settings come from the
 * process environment (APP_ENV, DB_DATABASE); there is no --force.
 */
#[Signature('e2e:prepare')]
#[Description('Recreate the e2e SQLite database (database/e2e.sqlite) with migrations, demo meeting types and a historical meeting without a topic')]
final class PrepareE2eDatabase extends Command
{
    public function handle(): int
    {
        $refusal = $this->refusal();
        if ($refusal !== null) {
            // Plain output: the components style wraps long paths.
            $this->error($refusal);

            return self::FAILURE;
        }

        $connection = (string) config('database.default');
        $database = $this->e2eDatabasePath();

        DB::purge($connection);
        foreach ([$database, "{$database}-wal", "{$database}-shm"] as $file) {
            File::delete($file);
        }
        File::put($database, '');

        $this->call('migrate', ['--database' => $connection, '--no-interaction' => true]);
        $this->call('db:seed', [
            '--database' => $connection,
            '--class' => DemoMeetingTypesSeeder::class,
            '--no-interaction' => true,
        ]);
        $this->call('db:seed', [
            '--database' => $connection,
            '--class' => E2eHistoricalMeetingSeeder::class,
            '--no-interaction' => true,
        ]);

        $this->components->info("E2E database recreated: {$database}");

        return self::SUCCESS;
    }

    private function refusal(): ?string
    {
        if (! app()->environment('e2e')) {
            return 'e2e:prepare runs only with APP_ENV=e2e.';
        }

        $connection = (string) config('database.default');
        $driver = (string) config("database.connections.{$connection}.driver");
        if ($driver !== 'sqlite') {
            return "e2e:prepare works only with SQLite; connection [{$connection}] uses [{$driver}].";
        }

        $database = (string) config("database.connections.{$connection}.database");
        if ($database !== $this->e2eDatabasePath()) {
            return "e2e:prepare recreates only {$this->e2eDatabasePath()}; DB_DATABASE is [{$database}].";
        }

        return null;
    }

    private function e2eDatabasePath(): string
    {
        return database_path('e2e.sqlite');
    }
}
