<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Встречи. Two meetings never overlap: the database itself rejects an overlapping [starts_at, ends_at)
 * on any INSERT or UPDATE (docs/adr/0002-sqlite-everywhere-db-enforced-no-overlap.md). The triggers abort
 * with their own marker, which App\Models\Meeting::OVERLAP_MARKER recognises; keep the two equal.
 */
return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('meetings', static function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('meeting_type_id', 64);
            $table->foreign('meeting_type_id')->references('id')->on('meeting_types');
            // UTC, always `Y-m-d H:i:s` (App\Models\Casts\UtcDateTime): text comparison is time comparison.
            $table->dateTime('starts_at')->index();
            $table->dateTime('ends_at');
            $table->string('guest_name', 100);
            $table->string('guest_email', 254);
            $table->text('guest_comment')->nullable();
            $table->timestamps();
        });

        DB::statement(<<<'SQL'
            CREATE TRIGGER meetings_no_overlap_on_insert
            BEFORE INSERT ON meetings
            WHEN EXISTS (
                SELECT 1 FROM meetings
                WHERE NEW.starts_at < meetings.ends_at AND NEW.ends_at > meetings.starts_at
            )
            BEGIN
                SELECT RAISE(ABORT, 'calendar_meetings_overlap');
            END
            SQL);

        DB::statement(<<<'SQL'
            CREATE TRIGGER meetings_no_overlap_on_update
            BEFORE UPDATE ON meetings
            WHEN EXISTS (
                SELECT 1 FROM meetings
                WHERE meetings.id <> OLD.id
                    AND NEW.starts_at < meetings.ends_at AND NEW.ends_at > meetings.starts_at
            )
            BEGIN
                SELECT RAISE(ABORT, 'calendar_meetings_overlap');
            END
            SQL);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('meetings');
    }
};
