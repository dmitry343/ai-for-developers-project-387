<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Тема встречи. Additive: existing rows get null, the no-overlap triggers and the interval stay intact.
 */
return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('meetings', static function (Blueprint $table) {
            $table->string('guest_topic', 100)->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('meetings', static function (Blueprint $table) {
            $table->dropColumn('guest_topic');
        });
    }
};
