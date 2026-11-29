<?php

namespace App\Services;

use Illuminate\Support\Facades\Storage;

/**
 * Genera variantes WebP (thumb/medium/large) a partir de la imagen original.
 * El original nunca se modifica: solo se escriben archivos derivados en la
 * misma carpeta con sufijo -thumb/-medium/-large.
 */
class ImagenVariantesService
{
    private const DISCO = 'public';

    private const CALIDAD = 88;

    /** Evita agotar memoria (512M) con fotos gigantes: por encima se sirve el original. */
    private const MAX_PIXELES = 25_000_000;

    public const TAMANOS = ['thumb' => 600, 'medium' => 1000, 'large' => 1600];

    public function rutaVariante(string $ruta, string $tamano): string
    {
        $dir = dirname($ruta);
        $base = pathinfo($ruta, PATHINFO_FILENAME);

        return ($dir === '.' ? '' : $dir.'/').$base.'-'.$tamano.'.webp';
    }

    public function existeVariante(string $ruta, string $tamano): bool
    {
        return Storage::disk(self::DISCO)->exists($this->rutaVariante($ruta, $tamano));
    }

    public function urlVariante(string $ruta, string $urlOriginal, string $tamano): string
    {
        if ($this->existeVariante($ruta, $tamano)) {
            return Storage::disk(self::DISCO)->url($this->rutaVariante($ruta, $tamano));
        }

        return $urlOriginal;
    }

    public function generarParaRuta(string $ruta, bool $forzar = false): int
    {
        $disco = Storage::disk(self::DISCO);

        if (! $disco->exists($ruta)) {
            return 0;
        }

        $abs = $disco->path($ruta);
        $info = @getimagesize($abs);

        if ($info === false) {
            return 0;
        }

        [$w, $h] = $info;

        if ($w * $h > self::MAX_PIXELES) {
            return 0;
        }

        $src = @imagecreatefromstring(file_get_contents($abs));

        if ($src === false) {
            return 0;
        }

        try {
            $orientada = $this->aplicarOrientacion($src, $abs, $info['mime'] ?? '');

            if ($orientada !== $src) {
                imagedestroy($src);
                $src = $orientada;
            }

            $w = imagesx($src);
            $h = imagesy($src);
            $creadas = 0;

            foreach (self::TAMANOS as $tamano => $ancho) {
                if (! $forzar && $this->existeVariante($ruta, $tamano)) {
                    continue;
                }

                $tw = min($w, $ancho);
                $th = max(1, (int) round($h * $tw / $w));

                $dst = imagecreatetruecolor($tw, $th);
                imagealphablending($dst, false);
                imagesavealpha($dst, true);
                imagecopyresampled($dst, $src, 0, 0, 0, 0, $tw, $th, $w, $h);

                ob_start();
                imagewebp($dst, null, self::CALIDAD);
                $bin = ob_get_clean();
                imagedestroy($dst);

                $disco->put($this->rutaVariante($ruta, $tamano), $bin);
                $creadas++;
            }

            return $creadas;
        } finally {
            imagedestroy($src);
        }
    }

    private function aplicarOrientacion($src, string $abs, string $mime)
    {
        if (! in_array($mime, ['image/jpeg', 'image/tiff'], true) || ! function_exists('exif_read_data')) {
            return $src;
        }

        $exif = @exif_read_data($abs);
        $orientacion = (int) ($exif['Orientation'] ?? 1);

        return match ($orientacion) {
            2 => $this->voltear($src, IMG_FLIP_HORIZONTAL),
            3 => $this->rotar($src, 180),
            4 => $this->voltear($src, IMG_FLIP_VERTICAL),
            5 => $this->transponer($src, -90),
            6 => $this->rotar($src, -90),
            7 => $this->transponer($src, 90),
            8 => $this->rotar($src, 90),
            default => $src,
        };
    }

    private function rotar($src, int $grados)
    {
        $rotada = imagerotate($src, $grados, 0);

        return $rotada === false ? $src : $rotada;
    }

    private function voltear($src, int $modo)
    {
        imageflip($src, $modo);

        return $src;
    }

    private function transponer($src, int $grados)
    {
        $rotada = imagerotate($src, $grados, 0);

        if ($rotada === false) {
            return $src;
        }

        imageflip($rotada, IMG_FLIP_HORIZONTAL);

        return $rotada;
    }

    public function eliminarVariantes(string $ruta): void
    {
        $disco = Storage::disk(self::DISCO);

        foreach (array_keys(self::TAMANOS) as $tamano) {
            $variante = $this->rutaVariante($ruta, $tamano);
            if ($disco->exists($variante)) {
                $disco->delete($variante);
            }
        }
    }
}
