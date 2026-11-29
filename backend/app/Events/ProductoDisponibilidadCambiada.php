<?php

namespace App\Events;

use App\Models\Producto;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Avisa que la disponibilidad de una prenda cambió (disponible/reservada/vendida).
 * Solo lleva el id y el nuevo estado; nunca datos sensibles ni precios.
 */
class ProductoDisponibilidadCambiada
{
    use Dispatchable;

    public function __construct(public readonly Producto $producto)
    {
    }
}
