<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Canal de eventos liviano (SSE).
 *
 * Solo avisa "algo cambió" con tipo de evento e id. Los datos sensibles
 * nunca viajan por este canal; se obtienen con los endpoints actuales y su
 * autenticación. Mantiene la conexión abierta con heartbeats y reconexión
 * del lado del cliente; si el canal falla, cada pantalla sigue con polling.
 */
class EventosController extends Controller
{
    public function stream(Request $request)
    {
        $token = $request->query('token');

        if (! $token) {
            return response()->json([
                'success' => false,
                'message' => 'Token requerido.',
            ], 401);
        }

        $accessToken = PersonalAccessToken::findToken($token);

        if (! $accessToken || ! $accessToken->tokenable) {
            return response()->json([
                'success' => false,
                'message' => 'Token inválido o expirado.',
            ], 401);
        }

        auth()->guard('sanctum')->setUser($accessToken->tokenable);

        $usuarioId = $accessToken->tokenable->getAuthIdentifier();

        header('Content-Type: text/event-stream; charset=utf-8');
        header('Cache-Control: no-cache, no-transform');
        header('Connection: keep-alive');
        header('X-Accel-Buffering: no');

        ignore_user_abort(true);
        set_time_limit(0);

        $this->enviarEvento('conectado', ['usuario_id' => $usuarioId]);

        $vivo = true;
        register_shutdown_function(function () use (&$vivo) {
            $vivo = false;
        });

        while ($vivo && connection_status() === CONNECTION_NORMAL) {
            sleep(25);

            if (connection_status() === CONNECTION_NORMAL) {
                $this->enviarEvento('heartbeat', ['at' => now()->toISOString()]);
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
