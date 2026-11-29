<?php

namespace App\Listeners;

use App\Events\PedidoCreado;
use App\Models\Notificacion;
use App\Services\NotificacionService;
use Illuminate\Support\Facades\Cache;

class GenerarNotificacionPedidoCreado
{
    public function __construct(private readonly NotificacionService $notificaciones)
    {
    }

    public function handle(PedidoCreado $event): void
    {
        $pedido = $event->pedido;

        if (! $pedido->relationLoaded('cliente')) {
            $pedido->load('cliente');
        }

        $this->notificaciones->crear(
            Notificacion::TIPO_PEDIDO_CREADO,
            sprintf(
                'Se recibió el pedido %s de %s por un total de Bs %s.',
                $pedido->numero_pedido,
                $pedido->cliente?->nombre ?? 'un cliente',
                number_format((float) $pedido->total, 2),
            ),
            $pedido->id,
            $pedido->cliente_id,
        );

        // Publica evento público para la tienda (solo tipo e id, sin datos sensibles).
        Cache::increment('eventos_tienda:contador');
        Cache::put('eventos_tienda:ultimo', [
            'tipo' => 'pedido_creado',
            'pedido_id' => $pedido->id,
            'numero_pedido' => $pedido->numero_pedido,
            'estado' => $pedido->estado,
            'at' => now()->toISOString(),
        ], 300);
    }
}