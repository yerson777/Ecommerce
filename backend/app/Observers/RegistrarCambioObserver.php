<?php

namespace App\Observers;

use App\Models\Banner;
use App\Models\Cambio;
use App\Models\Categoria;
use App\Models\CategoriaGasto;
use App\Models\Cliente;
use App\Models\Compra;
use App\Models\Comunicacion;
use App\Models\Condicion;
use App\Models\ConfiguracionHistorial;
use App\Models\Cupon;
use App\Models\Devolucion;
use App\Models\Envio;
use App\Models\Gasto;
use App\Models\Marca;
use App\Models\MetodoEntrega;
use App\Models\MetodoPago;
use App\Models\Movimiento;
use App\Models\Notificacion;
use App\Models\Oferta;
use App\Models\Pago;
use App\Models\Pedido;
use App\Models\PlantillaMensaje;
use App\Models\Producto;
use App\Models\ProductoImagen;
use App\Models\Proveedor;
use App\Models\Reserva;
use App\Models\Setting;
use App\Models\Talla;
use App\Models\User;
use App\Models\Venta;
use App\Models\ZonaEnvio;
use App\Services\RegistrarCambioService;
use Illuminate\Database\Eloquent\Model;

class RegistrarCambioObserver
{
    public function __construct(
        private readonly RegistrarCambioService $cambios,
    ) {}

    public function created(Model $model): void
    {
        $this->registrar($model, 'creado');
    }

    public function updated(Model $model): void
    {
        $this->registrar($model, 'actualizado');
    }

    public function deleted(Model $model): void
    {
        $this->registrar($model, 'eliminado');
    }

    private function registrar(Model $model, string $accion): void
    {
        if ($model instanceof Cambio) {
            return;
        }

        [$prefijo, $publico] = $this->describir($model);

        if ($prefijo === null) {
            return;
        }

        $tipo = $prefijo.'_'.$accion;

        if ($model instanceof Producto && $accion === 'actualizado' && $model->wasChanged('estado')) {
            $tipo = 'producto_disponibilidad_cambiada';
        }

        if ($model instanceof Pedido && $accion === 'actualizado' && $model->wasChanged('estado')) {
            $tipo = 'pedido_estado_cambiado';
        }

        if ($model instanceof ProductoImagen) {
            $tipo = 'producto_actualizado';
        }

        if ($model instanceof ConfiguracionHistorial) {
            $tipo = 'configuracion_actualizada';
        }

        $entidadId = $model instanceof ProductoImagen
            ? (int) $model->producto_id
            : (int) $model->getKey();

        $this->cambios->registrar($tipo, $entidadId > 0 ? $entidadId : null, $publico);
    }

    /**
     * @return array{0: string|null, 1: bool}
     */
    private function describir(Model $model): array
    {
        return match (true) {
            $model instanceof Producto,
            $model instanceof ProductoImagen => ['producto', true],
            $model instanceof Categoria => ['categoria', true],
            $model instanceof Talla => ['talla', true],
            $model instanceof Marca => ['marca', true],
            $model instanceof Condicion => ['condicion', true],
            $model instanceof Oferta => ['oferta', true],
            $model instanceof Banner => ['banner', true],
            $model instanceof ConfiguracionHistorial,
            $model instanceof MetodoPago,
            $model instanceof MetodoEntrega,
            $model instanceof Setting => ['configuracion', true],
            $model instanceof ZonaEnvio => ['zona_envio', true],
            $model instanceof Pedido => ['pedido', false],
            $model instanceof Pago => ['pago', false],
            $model instanceof Venta => ['venta', false],
            $model instanceof Reserva => ['reserva', false],
            $model instanceof Devolucion => ['devolucion', false],
            $model instanceof Envio => ['envio', false],
            $model instanceof Movimiento,
            $model instanceof Gasto,
            $model instanceof CategoriaGasto => ['caja', false],
            $model instanceof Compra => ['compra', false],
            $model instanceof Proveedor => ['proveedor', false],
            $model instanceof Cupon => ['cupon', false],
            $model instanceof Cliente => ['cliente', false],
            $model instanceof User => ['usuario', false],
            $model instanceof Notificacion => ['notificacion', false],
            $model instanceof PlantillaMensaje => ['plantilla', false],
            $model instanceof Comunicacion => ['comunicacion', false],
            default => [null, false],
        };
    }
}
