<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * Canal de eventos público para la tienda (sin autenticación).
 *
 * Solo avisa "algo cambió" con tipo de evento e id de producto. Los datos
 * sensibles nunca viajan por este canal. La tienda lee el estado actual con
 * sus endpoints existentes. El servidor mantiene la conexión abierta y, cada
 * pocos segundos, consulta la caché compartida para empujar eventos nuevos.
 */
class EventosTiendaController extends Controller
{
    private const CACHE_CONTADOR = 'eventos_tienda:contador';
    private const CACHE_ULTIMO = 'eventos_tienda:ultimo';
    private const CACHE_TTL_SEGUNDOS = 300;

    public function stream(Request $request)
    {
        header('Content-Type: text/event-stream; charset=utf-8');
        header('Cache-Control: no-cache, no-transform');
        header('Connection: keep-alive');
        header('X-Accel-Buffering: no');

        ignore_user_abort(true);
        set_time_limit(0);

        $ultimoContador = (int) Cache::get(self::CACHE_CONTADOR, 0);

        $this->enviarEvento('conectado', ['ok' => true]);

        $vivo = true;
        register_shutdown_function(function () use (&$vivo) {
            $vivo = false;
        });

        $latidosDesdeUltimoEvento = 0;

        while ($vivo && connection_status() === CONNECTION_NORMAL) {
            sleep(3);

            if (connection_status() === CONNECTION_NORMAL) {
                $contador = (int) Cache::get(self::CACHE_CONTADOR, 0);

                if ($contador > $ultimoContador) {
                    $evento = Cache::get(self::CACHE_ULTIMO);
                    if ($evento) {
                        $this->enviarEvento(
                            $evento['tipo'] ?? 'evento',
                            array_filter($evento, fn ($k) => $k !== 'tipo', ARRAY_FILTER_USE_KEY)
                        );
                    }
                    $ultimoContador = $contador;
                    $latidosDesdeUltimoEvento = 0;
                } else {
                    $latidosDesdeUltimoEvento++;
                    if ($latidosDesdeUltimoEvento >= 8) {
                        $this->enviarEvento('heartbeat', ['at' => now()->toISOString()]);
                        $latidosDesdeUltimoEvento = 0;
                    }
                }

                ob_flush();
                flush();
            }
        }
    }

    private function enviarEvento(string $tipo, array $datos = []): void
    {
        echo "event: {$tipo}\n";
        echo "data: " . json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n\n";
        ob_flush();
        flush();
    }
}
