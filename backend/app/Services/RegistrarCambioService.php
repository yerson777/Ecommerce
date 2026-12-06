<?php

namespace App\Services;

use App\Models\Cambio;
use Illuminate\Support\Facades\Schema;

class RegistrarCambioService
{
    private static ?bool $disponible = null;

    public function registrar(string $tipo, ?int $entidadId = null, bool $publico = false): void
    {
        if (self::$disponible === null) {
            try {
                self::$disponible = Schema::hasTable('cambios');
            } catch (\Throwable) {
                self::$disponible = false;
            }
        }

        if (! self::$disponible) {
            return;
        }

        Cambio::query()->insert([
            'tipo' => $tipo,
            'entidad_id' => $entidadId,
            'publico' => $publico,
            'created_at' => now(),
        ]);
    }
}
