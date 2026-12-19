<?php

use App\Http\Controllers\Api\V1\Admin\AuthController;
use App\Http\Controllers\Api\V1\Admin\CajaController;
use App\Http\Controllers\Api\V1\Admin\ClienteController;
use App\Http\Controllers\Api\V1\Admin\ComunicacionController;
use App\Http\Controllers\Api\V1\Admin\CompraController;
use App\Http\Controllers\Api\V1\Admin\CondicionController;
use App\Http\Controllers\Api\V1\Admin\ConfiguracionController;
use App\Http\Controllers\Api\V1\Admin\CambioController;
use App\Http\Controllers\Api\V1\Admin\DashboardController;
use App\Http\Controllers\Api\V1\Admin\DevolucionController;
use App\Http\Controllers\Api\V1\Admin\EnvioController;
use App\Http\Controllers\Api\V1\Admin\EventosController;
use App\Http\Controllers\Api\V1\Admin\ZonaEnvioController;
use App\Http\Controllers\Api\V1\Admin\GastoController;
use App\Http\Controllers\Api\V1\Admin\InventarioController;
use App\Http\Controllers\Api\V1\Admin\MarcaController;
use App\Http\Controllers\Api\V1\Admin\NotificacionController;
use App\Http\Controllers\Api\V1\Admin\PagoController;
use App\Http\Controllers\Api\V1\Admin\PedidoController;
use App\Http\Controllers\Api\V1\Admin\PlantillaMensajeController;
use App\Http\Controllers\Api\V1\Admin\ProductoImagenController;
use App\Http\Controllers\Api\V1\Admin\ProveedorController;
use App\Http\Controllers\Api\V1\Admin\ReporteController;
use App\Http\Controllers\Api\V1\Admin\ReservaController;
use App\Http\Controllers\Api\V1\Admin\UsuarioController;
use App\Http\Controllers\Api\V1\Admin\VentaController;
use App\Http\Controllers\Api\V1\Store\AuthController as StoreAuthController;
use App\Http\Controllers\Api\V1\Store\BannerController;
use App\Http\Controllers\Api\V1\Store\CambioController as StoreCambioController;
use App\Http\Controllers\Api\V1\Store\CategoriaController;
use App\Http\Controllers\Api\V1\Store\MiPedidoController;
use App\Http\Controllers\Api\V1\Store\CheckoutController;
use App\Http\Controllers\Api\V1\Store\ContactoController;
use App\Http\Controllers\Api\V1\Store\ConfiguracionController as StoreConfiguracionController;
use App\Http\Controllers\Api\V1\Store\CuponController;
use App\Http\Controllers\Api\V1\Store\EnvioController as StoreEnvioController;
use App\Http\Controllers\Api\V1\Store\MetodoPagoController as StoreMetodoPagoController;
use App\Http\Controllers\Api\V1\Store\OfertaController;
use App\Http\Controllers\Api\V1\Store\EventosTiendaController;
use App\Http\Controllers\Api\V1\Store\ProductoController;
use App\Http\Controllers\Api\V1\Store\TallaController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes - Everly
|--------------------------------------------------------------------------
|
|  /api/v1/store/*  -> Públicas (tienda Angular). Sin costo, margen ni datos
|                      administrativos.
|  /api/v1/admin/*  -> Protegidas con auth:sanctum.
|                      * role:super_admin,admin,vendedor   -> módulos operativos
|                      * role:super_admin,admin            -> módulos financieros
|                      * role:super_admin                  -> gestión de usuarios
|
*/

Route::get('/ping', fn () => response()->json([
    'success' => true,
    'message' => 'pong',
    'version' => 'v1',
]));

Route::group(['prefix' => 'v1'], function () {

    // Canal de eventos liviano (SSE). Autenticación manual por token en
    // query string porque EventSource no permite headers personalizados.
    Route::get('/eventos/stream', [EventosController::class, 'stream'])->name('eventos.stream');

    /* ====================== STORE (público) ====================== */
    Route::prefix('store')->name('store.')->group(function () {
        // Canal de eventos público (SSE) para disponibilidad de prendas.
        Route::get('/eventos/stream', [EventosTiendaController::class, 'stream'])->name('eventos.stream');

        // Cambios públicos (polling liviano) para refrescar la tienda sin SSE.
        Route::get('/cambios', [StoreCambioController::class, 'index'])->name('cambios.index');

        Route::get('/products', [ProductoController::class, 'index'])->name('productos.index');
        Route::get('/products/{id}', [ProductoController::class, 'show'])->name('productos.show');
        Route::get('/products/{id}/related', [ProductoController::class, 'relacionados'])->name('productos.relacionados');
        Route::get('/categories', [CategoriaController::class, 'index'])->name('categorias.index');
        Route::get('/sizes', [TallaController::class, 'index'])->name('tallas.index');
        Route::get('/banners', [BannerController::class, 'index'])->name('banners.index');

        // Datos públicos de la tienda (nombre, contacto, textos y moneda)
        Route::get('/configuracion', [StoreConfiguracionController::class, 'index'])->name('configuracion.index');

        // Oferta vigente (encabezado del catálogo al llegar desde un banner)
        Route::get('/ofertas/{id}', [OfertaController::class, 'show'])->name('ofertas.show');

        // Cupones disponibles para promociones activas (validación real en checkout)
        Route::get('/cupones/validar', [CuponController::class, 'validar'])->name('cupones.validar');

        // Carrito / checkout de la tienda
        Route::get('/metodos-entrega', [CheckoutController::class, 'metodosEntrega'])->name('metodos-entrega.index');
        Route::get('/modalidades-entrega', [StoreEnvioController::class, 'modalidades'])->name('modalidades-entrega.index');
        Route::get('/zonas-envio', [StoreEnvioController::class, 'zonas'])->name('zonas-envio.index');
        Route::get('/cotizar-envio', [StoreEnvioController::class, 'cotizar'])->name('envios.cotizar');
        Route::get('/metodos-pago', [CheckoutController::class, 'metodosPago'])->name('metodos-pago.index');
        Route::get('/metodos-pago/detalle', [StoreMetodoPagoController::class, 'index'])->name('metodos-pago.detalle');
        Route::post('/pedidos', [CheckoutController::class, 'crear'])->name('pedidos.store');
        Route::get('/pedidos/{numero_pedido}', [CheckoutController::class, 'seguimiento'])->name('pedidos.seguimiento');

        // Formulario de contacto público (sin auth, con límite de envíos)
        Route::post('/contacto', [ContactoController::class, 'store'])
            ->middleware('throttle:5,1')
            ->name('contacto.store');

        // Verificar si ya existe un cliente (aviso suave en checkout, sin revelar datos)
        Route::get('/clientes/existe', [CheckoutController::class, 'clienteExiste'])
            ->middleware('throttle:10,1')
            ->name('clientes.existe');

        /* ---- Cuentas de cliente (opcionales) ---- */
        Route::prefix('auth')->name('auth.')->group(function () {
            Route::post('/registro', [StoreAuthController::class, 'registro'])
                ->middleware('throttle:registro')
                ->name('registro');
            Route::post('/login', [StoreAuthController::class, 'login'])
                ->middleware('throttle:login')
                ->name('login');
            Route::post('/recuperar', [StoreAuthController::class, 'recuperar'])
                ->middleware('throttle:recuperar')
                ->name('recuperar');
            Route::post('/restablecer', [StoreAuthController::class, 'restablecer'])
                ->middleware('throttle:recuperar')
                ->name('restablecer');

            Route::middleware(['auth:sanctum', 'abilities:cliente', 'cliente'])->group(function () {
                Route::post('/logout', [StoreAuthController::class, 'logout'])->name('logout');
                Route::get('/perfil', [StoreAuthController::class, 'perfil'])->name('perfil');
                Route::put('/perfil', [StoreAuthController::class, 'actualizarPerfil'])->name('perfil.update');
                Route::put('/password', [StoreAuthController::class, 'cambiarPassword'])->name('password.update');
            });
        });

        Route::middleware(['auth:sanctum', 'abilities:cliente', 'cliente'])->group(function () {
            Route::get('/mis-pedidos', [MiPedidoController::class, 'index'])->name('mis-pedidos.index');
            Route::get('/mis-pedidos/{numero}', [MiPedidoController::class, 'show'])->name('mis-pedidos.show');
        });
    });

    /* ====================== ADMIN (autenticado) ====================== */
    Route::prefix('admin')->name('admin.')->group(function () {

        Route::post('/auth/login', [AuthController::class, 'login'])
            ->middleware('throttle:login')
            ->name('auth.login');

        Route::middleware(['auth:sanctum', 'abilities:admin'])->group(function () {
            Route::post('/auth/logout', [AuthController::class, 'logout'])->name('auth.logout');
            Route::get('/auth/me', [AuthController::class, 'me'])->name('auth.me');

            // ==== Cambios (polling liviano para tiempo real) ====
            Route::get('/cambios', [CambioController::class, 'index'])->name('cambios.index');

            // ==== Notificaciones ====
            Route::get('/notificaciones', [NotificacionController::class, 'index'])->name('notificaciones.index');
            Route::get('/notificaciones/contador', [NotificacionController::class, 'contador'])->name('notificaciones.contador');
            Route::post('/notificaciones/{id}/leida', [NotificacionController::class, 'marcarLeida'])->name('notificaciones.marcar-leida');
            Route::post('/notificaciones/leidas', [NotificacionController::class, 'marcarTodasLeidas'])->name('notificaciones.marcar-todas-leidas');

            // ==== Comunicaciones ====
            Route::get('/comunicaciones', [ComunicacionController::class, 'index'])->name('comunicaciones.index');
            Route::post('/comunicaciones', [ComunicacionController::class, 'store'])->name('comunicaciones.store');

            // ==== Plantillas de mensaje ====
            Route::get('/plantillas-mensajes', [PlantillaMensajeController::class, 'index'])->name('plantillas-mensajes.index');
            Route::post('/plantillas-mensajes', [PlantillaMensajeController::class, 'store'])->name('plantillas-mensajes.store');
            Route::get('/plantillas-mensajes/{id}', [PlantillaMensajeController::class, 'mostrar'])->name('plantillas-mensajes.mostrar');
            Route::put('/plantillas-mensajes/{id}', [PlantillaMensajeController::class, 'actualizar'])->name('plantillas-mensajes.actualizar');
            Route::delete('/plantillas-mensajes/{id}', [PlantillaMensajeController::class, 'eliminar'])->name('plantillas-mensajes.eliminar');
        });

        // ==== Módulos operativos (super_admin, admin y vendedor) ====
        Route::middleware(['auth:sanctum', 'abilities:admin', 'role:super_admin,admin,vendedor'])->group(function () {
            Route::get('/productos', [App\Http\Controllers\Api\V1\Admin\ProductoController::class, 'index'])->name('productos.index');
            Route::post('/productos', [App\Http\Controllers\Api\V1\Admin\ProductoController::class, 'store'])->name('productos.store');
            Route::get('/productos/exportar', [App\Http\Controllers\Api\V1\Admin\ProductoController::class, 'exportar'])->name('productos.exportar');
            Route::post('/productos/{id}/duplicar', [App\Http\Controllers\Api\V1\Admin\ProductoController::class, 'duplicar'])->name('productos.duplicar');
            Route::get('/productos/{id}', [App\Http\Controllers\Api\V1\Admin\ProductoController::class, 'show'])->name('productos.show');
            Route::put('/productos/{id}', [App\Http\Controllers\Api\V1\Admin\ProductoController::class, 'update'])->name('productos.update');
            Route::delete('/productos/{id}', [App\Http\Controllers\Api\V1\Admin\ProductoController::class, 'destroy'])->name('productos.destroy');

            Route::get('/inventario', [InventarioController::class, 'resumen'])->name('inventario.resumen');
            Route::get('/inventario/listado', [InventarioController::class, 'listado'])->name('inventario.listado');
            Route::get('/inventario/sin-rotacion', [InventarioController::class, 'sinRotacion'])->name('inventario.sin-rotacion');
            Route::get('/inventario/exportar', [InventarioController::class, 'exportar'])->name('inventario.exportar');
            Route::post('/inventario/reservar', [InventarioController::class, 'reservar'])->name('inventario.reservar');
            Route::post('/inventario/liberar', [InventarioController::class, 'liberar'])->name('inventario.liberar');
            Route::post('/inventario/vender', [InventarioController::class, 'vender'])->name('inventario.vender');
            Route::post('/inventario/verificar', [InventarioController::class, 'verificar'])->name('inventario.verificar');
            Route::post('/inventario/revision', [InventarioController::class, 'revision'])->name('inventario.revision');

            Route::get('/productos/{id}/historial', [App\Http\Controllers\Api\V1\Admin\ProductoController::class, 'historial'])->name('productos.historial');

            // Imágenes de producto
            Route::get('/productos/{id}/imagenes', [ProductoImagenController::class, 'index'])->name('productos.imagenes');
            Route::post('/productos/{id}/imagenes', [ProductoImagenController::class, 'store'])->name('productos.imagenes.store');
            Route::put('/productos/{id}/imagenes/orden', [ProductoImagenController::class, 'reorder'])->name('productos.imagenes.orden');
            Route::put('/productos/{id}/imagenes/{imagen}/principal', [ProductoImagenController::class, 'setPrincipal'])->name('productos.imagenes.principal');
            Route::post('/productos/{id}/imagenes/{imagen}', [ProductoImagenController::class, 'replace'])->name('productos.imagenes.replace');
            Route::delete('/productos/{id}/imagenes/{imagen}', [ProductoImagenController::class, 'destroy'])->name('productos.imagenes.destroy');

            Route::get('/categorias', [App\Http\Controllers\Api\V1\Admin\CategoriaController::class, 'index'])->name('categorias.index');
            Route::post('/categorias', [App\Http\Controllers\Api\V1\Admin\CategoriaController::class, 'store'])->name('categorias.store');
            Route::get('/categorias/{id}', [App\Http\Controllers\Api\V1\Admin\CategoriaController::class, 'show'])->name('categorias.show');
            Route::match(['put', 'post'], '/categorias/{id}', [App\Http\Controllers\Api\V1\Admin\CategoriaController::class, 'update'])->name('categorias.update');
            Route::delete('/categorias/{id}', [App\Http\Controllers\Api\V1\Admin\CategoriaController::class, 'destroy'])->name('categorias.destroy');
            Route::post('/categorias/{id}/mover-productos', [App\Http\Controllers\Api\V1\Admin\CategoriaController::class, 'moverProductos'])->name('categorias.mover-productos');

            Route::get('/condiciones', [CondicionController::class, 'index'])->name('condiciones.index');
            Route::post('/condiciones', [CondicionController::class, 'store'])->name('condiciones.store');
            Route::get('/condiciones/{id}', [CondicionController::class, 'show'])->name('condiciones.show');
            Route::put('/condiciones/{id}', [CondicionController::class, 'update'])->name('condiciones.update');
            Route::delete('/condiciones/{id}', [CondicionController::class, 'destroy'])->name('condiciones.destroy');

            Route::get('/tallas', [App\Http\Controllers\Api\V1\Admin\TallaController::class, 'index'])->name('tallas.index');
            Route::post('/tallas', [App\Http\Controllers\Api\V1\Admin\TallaController::class, 'store'])->name('tallas.store');
            Route::get('/tallas/{id}', [App\Http\Controllers\Api\V1\Admin\TallaController::class, 'show'])->name('tallas.show');
            Route::put('/tallas/{id}', [App\Http\Controllers\Api\V1\Admin\TallaController::class, 'update'])->name('tallas.update');
            Route::delete('/tallas/{id}', [App\Http\Controllers\Api\V1\Admin\TallaController::class, 'destroy'])->name('tallas.destroy');

            Route::get('/marcas', [MarcaController::class, 'index'])->name('marcas.index');
            Route::post('/marcas', [MarcaController::class, 'store'])->name('marcas.store');
            Route::get('/marcas/{id}', [MarcaController::class, 'show'])->name('marcas.show');
            Route::match(['put', 'post'], '/marcas/{id}', [MarcaController::class, 'update'])->name('marcas.update');
            Route::delete('/marcas/{id}', [MarcaController::class, 'destroy'])->name('marcas.destroy');

            Route::get('/clientes', [ClienteController::class, 'index'])->name('clientes.index');
            Route::post('/clientes', [ClienteController::class, 'store'])->name('clientes.store');
            Route::get('/clientes/opciones', [ClienteController::class, 'opciones'])->name('clientes.opciones');
            Route::get('/clientes/duplicados', [ClienteController::class, 'duplicados'])->name('clientes.duplicados');
            Route::get('/clientes/exportar', [ClienteController::class, 'exportar'])->name('clientes.exportar');
            Route::post('/clientes/unir', [ClienteController::class, 'unir'])->name('clientes.unir');
            Route::get('/clientes/{id}', [ClienteController::class, 'show'])->name('clientes.show');
            Route::put('/clientes/{id}', [ClienteController::class, 'update'])->name('clientes.update');
            Route::delete('/clientes/{id}', [ClienteController::class, 'destroy'])->name('clientes.destroy');

            // Envíos y entregas (operación)
            Route::get('/envios', [EnvioController::class, 'index'])->name('envios.index');
            Route::get('/envios/por-enviar', [EnvioController::class, 'porEnviar'])->name('envios.por-enviar');
            Route::get('/envios/exportar', [EnvioController::class, 'exportar'])->name('envios.exportar');
            Route::get('/envios/modalidades', [EnvioController::class, 'modalidades'])->name('envios.modalidades');
            Route::get('/envios/{id}', [EnvioController::class, 'show'])->name('envios.show');
            Route::post('/envios/{id}/estado', [EnvioController::class, 'cambiarEstado'])->name('envios.estado');
            Route::put('/envios/{id}/datos', [EnvioController::class, 'actualizarDatos'])->name('envios.datos');

            Route::get('/pedidos', [PedidoController::class, 'index'])->name('pedidos.index');
            Route::get('/pedidos/{id}', [PedidoController::class, 'show'])->name('pedidos.show');
            Route::put('/pedidos/{id}/estado', [PedidoController::class, 'cambiarEstado'])->name('pedidos.estado');
            Route::post('/pedidos/{id}/devolver', [PedidoController::class, 'devolver'])->name('pedidos.devolver');

            Route::get('/ventas', [VentaController::class, 'index'])->name('ventas.index');
            Route::post('/ventas', [VentaController::class, 'store'])->name('ventas.store');
            Route::get('/ventas/metodos-pago', [VentaController::class, 'metodosPago'])->name('ventas.metodos-pago');
            Route::get('/ventas/{venta}', [VentaController::class, 'show'])->name('ventas.show');
            Route::post('/ventas/{venta}/anular', [VentaController::class, 'anular'])->name('ventas.anular');

            // Reservas
            Route::get('/reservas', [ReservaController::class, 'index'])->name('reservas.index');
            Route::post('/reservas', [ReservaController::class, 'store'])->name('reservas.store');
            Route::post('/reservas/{id}/convertir', [ReservaController::class, 'convertirEnVenta'])->name('reservas.convertir');
            Route::post('/reservas/{id}/liberar', [ReservaController::class, 'liberar'])->name('reservas.liberar');

            // Devoluciones (registro pendiente + aprobación en dos fases)
            Route::get('/devoluciones', [DevolucionController::class, 'index'])->name('devoluciones.index');
            Route::get('/devoluciones/ventas-disponibles', [DevolucionController::class, 'ventasDisponibles'])->name('devoluciones.ventas-disponibles');
            Route::post('/devoluciones', [DevolucionController::class, 'store'])->name('devoluciones.store');
            Route::get('/devoluciones/{id}', [DevolucionController::class, 'show'])->name('devoluciones.show');
            Route::post('/devoluciones/{id}/aprobar', [DevolucionController::class, 'aprobar'])->name('devoluciones.aprobar');
            Route::post('/devoluciones/{id}/rechazar', [DevolucionController::class, 'rechazar'])->name('devoluciones.rechazar');
            Route::post('/devoluciones/{id}/reembolsar', [DevolucionController::class, 'reembolsar'])->name('devoluciones.reembolsar');

            // Banners del carrusel de la tienda
            Route::get('/banners', [App\Http\Controllers\Api\V1\Admin\BannerController::class, 'index'])->name('banners.index');
            Route::post('/banners', [App\Http\Controllers\Api\V1\Admin\BannerController::class, 'store'])->name('banners.store');
            Route::put('/banners/orden', [App\Http\Controllers\Api\V1\Admin\BannerController::class, 'reorder'])->name('banners.orden');
            Route::post('/banners/{id}', [App\Http\Controllers\Api\V1\Admin\BannerController::class, 'update'])->name('banners.update');
            Route::delete('/banners/{id}', [App\Http\Controllers\Api\V1\Admin\BannerController::class, 'destroy'])->name('banners.destroy');

            // Ofertas (catálogo): el precio final siempre lo calcula el servidor
            Route::get('/ofertas', [App\Http\Controllers\Api\V1\Admin\OfertaController::class, 'index'])->name('ofertas.index');
            Route::post('/ofertas', [App\Http\Controllers\Api\V1\Admin\OfertaController::class, 'store'])->name('ofertas.store');
            Route::post('/ofertas/{id}/estado', [App\Http\Controllers\Api\V1\Admin\OfertaController::class, 'cambiarEstado'])->name('ofertas.estado');
            Route::get('/ofertas/{id}', [App\Http\Controllers\Api\V1\Admin\OfertaController::class, 'show'])->name('ofertas.show');
            Route::put('/ofertas/{id}', [App\Http\Controllers\Api\V1\Admin\OfertaController::class, 'update'])->name('ofertas.update');
            Route::delete('/ofertas/{id}', [App\Http\Controllers\Api\V1\Admin\OfertaController::class, 'destroy'])->name('ofertas.destroy');
        });

        // ==== Módulos financieros (super_admin y admin) ====
        Route::middleware(['auth:sanctum', 'abilities:admin', 'role:super_admin,admin'])->group(function () {
            // ==== Cupones (promociones) ====
            Route::get('/cupones', [App\Http\Controllers\Api\V1\Admin\CuponController::class, 'index'])->name('cupones.index');
            Route::post('/cupones', [App\Http\Controllers\Api\V1\Admin\CuponController::class, 'store'])->name('cupones.store');
            Route::get('/cupones/{id}', [App\Http\Controllers\Api\V1\Admin\CuponController::class, 'show'])->name('cupones.show');
            Route::put('/cupones/{id}', [App\Http\Controllers\Api\V1\Admin\CuponController::class, 'update'])->name('cupones.update');
            Route::delete('/cupones/{id}', [App\Http\Controllers\Api\V1\Admin\CuponController::class, 'destroy'])->name('cupones.destroy');

            Route::get('/pagos', [PagoController::class, 'index'])->name('pagos.index');
            Route::get('/pagos/por-cobrar', [PagoController::class, 'porCobrar'])->name('pagos.por-cobrar');
            Route::post('/pagos', [PagoController::class, 'store'])->name('pagos.store');
            Route::get('/pagos/{id}', [PagoController::class, 'show'])->name('pagos.show');
            Route::post('/pagos/{id}/confirmar', [PagoController::class, 'confirmar'])->name('pagos.confirmar');
            Route::post('/pagos/{id}/anular', [PagoController::class, 'anular'])->name('pagos.anular');
            Route::post('/pagos/{id}/comprobante', [PagoController::class, 'subirComprobante'])->name('pagos.comprobante');
            Route::get('/pagos/{id}/comprobante', [PagoController::class, 'descargarComprobante'])->name('pagos.descargar-comprobante');
            Route::get('/metodos-pago', [PagoController::class, 'metodosPago'])->name('metodos-pago.index');

            // Gastos operativos
            Route::get('/gastos/categorias', [GastoController::class, 'categorias'])->name('gastos.categorias');
            Route::get('/gastos', [GastoController::class, 'index'])->name('gastos.index');
            Route::post('/gastos', [GastoController::class, 'store'])->name('gastos.store');
            Route::get('/gastos/{id}', [GastoController::class, 'show'])->name('gastos.show');
            Route::delete('/gastos/{id}', [GastoController::class, 'destroy'])->name('gastos.destroy');

            // Envíos: configuración y costo real (solo admin)
            Route::get('/envios/config/zonas', [ZonaEnvioController::class, 'index'])->name('envios.config.zonas');
            Route::post('/envios/config/zonas', [ZonaEnvioController::class, 'store'])->name('envios.config.zonas.store');
            Route::put('/envios/config/zonas/{id}', [ZonaEnvioController::class, 'update'])->name('envios.config.zonas.update');
            Route::post('/envios/config/zonas/{id}/estado', [ZonaEnvioController::class, 'cambiarEstado'])->name('envios.config.zonas.estado');
            Route::get('/envios/config/modalidades', [ZonaEnvioController::class, 'modalidades'])->name('envios.config.modalidades');
            Route::put('/envios/config/modalidades/{id}', [ZonaEnvioController::class, 'actualizarModalidad'])->name('envios.config.modalidades.update');
            Route::post('/envios/{id}/costo-real', [EnvioController::class, 'costoReal'])->name('envios.costo-real');

            Route::get('/caja/movimientos', [CajaController::class, 'movimientos'])->name('caja.movimientos');
            Route::post('/caja/movimientos', [CajaController::class, 'store'])->name('caja.movimientos.store');
            Route::get('/caja/flujo', [CajaController::class, 'flujo'])->name('caja.flujo');
            Route::get('/caja/saldo', [CajaController::class, 'saldo'])->name('caja.saldo');
            Route::get('/caja/resumen-por-metodo', [CajaController::class, 'resumenPorMetodo'])->name('caja.resumen-por-metodo');
            Route::get('/caja/cierre-diario', [CajaController::class, 'cierreDiario'])->name('caja.cierre-diario');
            Route::delete('/caja/movimientos/{id}', [CajaController::class, 'destroy'])->name('caja.movimientos.destroy');

            // ==== Configuración ====
            Route::get('/config/metodos-pago', [ConfiguracionController::class, 'metodosPago'])->name('config.metodos-pago');
            Route::put('/config/metodos-pago/{id}', [ConfiguracionController::class, 'actualizarMetodoPago'])->name('config.metodos-pago.update');
            Route::post('/config/metodos-pago/{id}', [ConfiguracionController::class, 'guardarMetodoPago'])->name('config.metodos-pago.guardar');
            Route::get('/config/metodos-entrega', [ConfiguracionController::class, 'metodosEntrega'])->name('config.metodos-entrega');
            Route::post('/config/metodos-entrega', [ConfiguracionController::class, 'agregarMetodoEntrega'])->name('config.metodos-entrega.store');
            Route::put('/config/metodos-entrega/{id}', [ConfiguracionController::class, 'actualizarMetodoEntrega'])->name('config.metodos-entrega.update');
            Route::delete('/config/metodos-entrega/{id}', [ConfiguracionController::class, 'eliminarMetodoEntrega'])->name('config.metodos-entrega.destroy');

            Route::get('/config/tienda', [ConfiguracionController::class, 'tienda'])->name('config.tienda');
            Route::post('/config/tienda', [ConfiguracionController::class, 'actualizarTienda'])->name('config.tienda.update');
            Route::get('/config/tienda/historial', [ConfiguracionController::class, 'historialTienda'])->name('config.tienda.historial');

            // ==== Compras y proveedores ====
            Route::get('/proveedores', [ProveedorController::class, 'index'])->name('proveedores.index');
            Route::post('/proveedores', [ProveedorController::class, 'store'])->name('proveedores.store');
            Route::get('/proveedores/{id}', [ProveedorController::class, 'show'])->name('proveedores.show');
            Route::put('/proveedores/{id}', [ProveedorController::class, 'update'])->name('proveedores.update');
            Route::post('/proveedores/{id}/estado', [ProveedorController::class, 'cambiarEstado'])->name('proveedores.estado');
            Route::delete('/proveedores/{id}', [ProveedorController::class, 'destroy'])->name('proveedores.destroy');

            Route::get('/compras', [CompraController::class, 'index'])->name('compras.index');
            Route::post('/compras', [CompraController::class, 'store'])->name('compras.store');
            Route::get('/compras/exportar', [CompraController::class, 'exportar'])->name('compras.exportar');
            Route::get('/compras/{id}', [CompraController::class, 'show'])->name('compras.show');
            Route::put('/compras/{id}', [CompraController::class, 'update'])->name('compras.update');
            Route::post('/compras/{id}/anular', [CompraController::class, 'anular'])->name('compras.anular');
            Route::delete('/compras/{id}', [CompraController::class, 'destroy'])->name('compras.destroy');

            // ==== Reportes y Estadísticas ====
            Route::get('/reportes/resumen', [ReporteController::class, 'resumen'])->name('reportes.resumen');
            Route::get('/reportes/dashboard', [ReporteController::class, 'resumenFiltrado'])->name('reportes.dashboard');
            Route::get('/reportes/ventas-periodo', [ReporteController::class, 'ventasPorPeriodo'])->name('reportes.ventas-periodo');
            Route::get('/reportes/productos-mas-vendidos', [ReporteController::class, 'productosMasVendidos'])->name('reportes.productos-mas-vendidos');
            Route::get('/reportes/ventas-por-categoria', [ReporteController::class, 'ventasPorCategoria'])->name('reportes.ventas-por-categoria');
            Route::get('/reportes/ventas-por-talla', [ReporteController::class, 'ventasPorTalla'])->name('reportes.ventas-por-talla');
            Route::get('/reportes/ventas-por-marca', [ReporteController::class, 'ventasPorMarca'])->name('reportes.ventas-por-marca');
            Route::get('/reportes/ganancia-por-lote', [ReporteController::class, 'gananciaPorLote'])->name('reportes.ganancia-por-lote');
            Route::get('/reportes/ganancia-por-origen', [ReporteController::class, 'gananciaPorOrigen'])->name('reportes.ganancia-por-origen');
            Route::get('/reportes/tiempo-promedio-venta', [ReporteController::class, 'tiempoPromedioVenta'])->name('reportes.tiempo-promedio-venta');
            Route::get('/reportes/comparacion', [ReporteController::class, 'comparacionPeriodo'])->name('reportes.comparacion');
            Route::get('/reportes/clientes', [ReporteController::class, 'clientes'])->name('reportes.clientes');
            Route::get('/reportes/pagos', [ReporteController::class, 'pagos'])->name('reportes.pagos');
            Route::get('/reportes/pagos-por-metodo', [ReporteController::class, 'pagosPorMetodo'])->name('reportes.pagos-por-metodo');
            Route::get('/reportes/inventario', [ReporteController::class, 'inventario'])->name('reportes.inventario');
            Route::get('/reportes/pedidos', [ReporteController::class, 'pedidos'])->name('reportes.pedidos');
            Route::get('/reportes/metodos-pago', [ReporteController::class, 'metodosPago'])->name('reportes.metodos-pago');
            Route::get('/reportes/exportar/{tipo}', [ReporteController::class, 'exportar'])->name('reportes.exportar');

            Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');
        });

        // ==== Gestión de usuarios (solo super_admin) ====
        Route::middleware(['auth:sanctum', 'abilities:admin', 'role:super_admin'])->group(function () {
            Route::get('/usuarios', [UsuarioController::class, 'index'])->name('usuarios.index');
            Route::post('/usuarios', [UsuarioController::class, 'store'])->name('usuarios.store');
            Route::get('/usuarios/{id}', [UsuarioController::class, 'show'])->name('usuarios.show');
            Route::put('/usuarios/{id}', [UsuarioController::class, 'update'])->name('usuarios.update');
            Route::delete('/usuarios/{id}', [UsuarioController::class, 'destroy'])->name('usuarios.destroy');
        });
    });
});

// Ruta de verificación histórica (auth:sanctum)
Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware(['auth:sanctum', 'abilities:admin']);
