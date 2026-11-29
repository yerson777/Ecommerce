<?php

namespace App\Console\Commands;

use App\Models\ProductoImagen;
use App\Services\ImagenVariantesService;
use Illuminate\Console\Command;

class GenerarVariantesImagenes extends Command
{
    protected $signature = 'imagenes:generar-variantes
                            {--apply : Genera las variantes (por defecto solo simula)}
                            {--limit= : Máximo de imágenes a revisar}';

    protected $description = 'Genera variantes WebP (thumb/medium/large) de las fotos existentes sin tocar los originales.';

    public function handle(ImagenVariantesService $variantes): int
    {
        $limite = $this->option('limit');
        $limite = $limite !== null ? max(1, (int) $limite) : null;

        $ids = ProductoImagen::query()
            ->orderBy('id')
            ->when($limite, fn ($q) => $q->limit($limite))
            ->pluck('id');

        $revisadas = 0;
        $faltantes = 0;
        $generadas = 0;
        $errores = 0;

        foreach ($ids->chunk(50) as $chunk) {
            foreach (ProductoImagen::query()->whereIn('id', $chunk)->get() as $imagen) {
                $revisadas++;
                $faltan = 0;
                foreach (array_keys(ImagenVariantesService::TAMANOS) as $tamano) {
                    if (! $variantes->existeVariante($imagen->ruta, $tamano)) {
                        $faltan++;
                    }
                }

                if ($faltan === 0) {
                    continue;
                }

                $faltantes += $faltan;

                if (! $this->option('apply')) {
                    continue;
                }

                try {
                    $variantes->generarParaRuta($imagen->ruta);
                    $generadas += $faltan;
                } catch (\Throwable $e) {
                    $errores++;
                    $this->error("Imagen {$imagen->id}: {$e->getMessage()}");
                }
            }
        }

        $this->line("Imágenes revisadas: {$revisadas}");
        $this->line("Variantes faltantes: {$faltantes}");

        if ($this->option('apply')) {
            $this->info("Variantes generadas: {$generadas}");
            if ($errores > 0) {
                $this->warn("Errores: {$errores}");
            }
        } else {
            $this->warn('Modo simulación (dry-run). Usá --apply para generar las variantes.');
        }

        return self::SUCCESS;
    }
}
