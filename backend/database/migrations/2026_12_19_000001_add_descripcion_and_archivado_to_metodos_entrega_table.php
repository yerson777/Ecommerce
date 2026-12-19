<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('metodos_entrega', function (Blueprint $table) {
            $table->string('descripcion', 255)->nullable()->after('nombre');
            $table->boolean('archivado')->default(false)->after('activo');
        });
    }

    public function down(): void
    {
        Schema::table('metodos_entrega', function (Blueprint $table) {
            $table->dropColumn(['descripcion', 'archivado']);
        });
    }
};
