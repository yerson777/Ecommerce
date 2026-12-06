<?php

namespace App\Providers;

use App\Models\Banner;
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
use App\Observers\RegistrarCambioObserver;
use Illuminate\Support\ServiceProvider;

class CambiosServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $modelos = [
            Producto::class,
            ProductoImagen::class,
            Categoria::class,
            Talla::class,
            Marca::class,
            Condicion::class,
            Oferta::class,
            Banner::class,
            ConfiguracionHistorial::class,
            MetodoPago::class,
            MetodoEntrega::class,
            Setting::class,
            ZonaEnvio::class,
            Pedido::class,
            Pago::class,
            Venta::class,
            Reserva::class,
            Devolucion::class,
            Envio::class,
            Movimiento::class,
            Gasto::class,
            CategoriaGasto::class,
            Compra::class,
            Proveedor::class,
            Cupon::class,
            Cliente::class,
            User::class,
            Notificacion::class,
            PlantillaMensaje::class,
            Comunicacion::class,
        ];

        foreach ($modelos as $modelo) {
            $modelo::observe(RegistrarCambioObserver::class);
        }
    }
}
