<?php

namespace App\Console\Commands;

use App\Models\ProductoImagen;
use App\Services\ImagenVariantesService;
use Illuminate\Console\Command;

class GenerarVariantesImagenes extends Command
{
    protected $signature = 'imagenes:generar-variantes
                            {--apply : Genera las variantes (por defecto solo simula)}
                            {--regenerar : Recrea las variantes existentes}
                            {--limit= : Máximo de imágenes a revisar}';

    protected $description = 'Genera variantes WebP (thumb/medium/large) de las fotos existentes sin tocar los originales.';

    public function handle(ImagenVariantesService $variantes): int
    {
        $limite = $this->option('limit');
        $limite = $limite !== null ? max(1, (int) $limite) : null;
        $regenerar = (bool) $this->option('regenerar');

        $ids = ProductoImagen::query()
            ->orderBy('id')
            ->when($limite, fn ($q) => $q->limit($limite))
            ->pluck('id');

        $revisadas = 0;
        $faltantes = 0;
        $generadas = 0;
        $omitidas = 0;
        $errores = 0;

        foreach ($ids->chunk(50) as $chunk) {
            foreach (ProductoImagen::query()->whereIn('id', $chunk)->get() as $imagen) {
                $revisadas++;
                $pendientes = [];
                foreach (array_keys(ImagenVariantesService::TAMANOS) as $tamano) {
                    if ($regenerar || ! $variantes->existeVariante($imagen->ruta, $tamano)) {
                        $pendientes[] = $tamano;
                    }
                }

                if ($pendientes === []) {
                    continue;
                }

                $faltantes += count($pendientes);

                if (! $this->option('apply')) {
                    continue;
                }

                try {
                    $creadas = $variantes->generarParaRuta($imagen->ruta, $regenerar);
                    $generadas += $creadas;
                    $omitidas += count($pendientes) - $creadas;
                } catch (\Throwable $e) {
                    $errores++;
                    $this->error("Imagen {$imagen->id}: {$e->getMessage()}");
                }
            }
        }

        $this->line("Imágenes revisadas: {$revisadas}");
        $this->line(($regenerar ? 'Variantes a regenerar: ' : 'Variantes faltantes: ').$faltantes);

        if ($this->option('apply')) {
            $this->info(($regenerar ? 'Variantes regeneradas: ' : 'Variantes generadas: ').$generadas);
            if ($omitidas > 0) {
                $this->warn("Variantes omitidas (original no procesable o mayor a 25MP): {$omitidas}");
            }
            if ($errores > 0) {
                $this->warn("Errores: {$errores}");
            }
        } else {
            $this->warn('Modo simulación (dry-run). Usá --apply para generar las variantes.');
        }

        return self::SUCCESS;
    }
}
