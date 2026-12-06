<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cambios', function (Blueprint $table) {
            $table->id();
            $table->string('tipo', 60);
            $table->unsignedBigInteger('entidad_id')->nullable();
            $table->boolean('publico')->default(false);
            $table->timestamp('created_at')->useCurrent();
            $table->index(['publico', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cambios');
    }
};
