<?php

namespace App\Http\Resources\V1;

use App\Services\ImagenVariantesService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Representación administrativa de una imagen de producto.
 * Incluye ruta interna y nombre original (útil para gestión).
 */
class ProductoImagenResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $variantes = app(ImagenVariantesService::class);

        return [
            'id' => $this->id,
            'producto_id' => $this->producto_id,
            'ruta' => $this->ruta,
            'url' => $this->url,
            'url_thumb' => $variantes->urlVariante($this->ruta, $this->url, 'thumb'),
            'url_medium' => $variantes->urlVariante($this->ruta, $this->url, 'medium'),
            'url_large' => $variantes->urlVariante($this->ruta, $this->url, 'large'),
            'nombre_original' => $this->nombre_original,
            'es_principal' => $this->es_principal,
            'orden' => $this->orden,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}