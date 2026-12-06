<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Http\Controllers\Controller;
use App\Models\Cambio;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CambioController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $consulta = Cambio::query()->where('publico', true);

        if (! $request->has('since')) {
            return response()->json([
                'success' => true,
                'message' => 'Versión actual de cambios.',
                'data' => [
                    'version' => (int) $consulta->max('id'),
                    'cambios' => [],
                ],
            ]);
        }

        $since = max(0, (int) $request->query('since', 0));

        $cambios = $consulta
            ->where('id', '>', $since)
            ->orderBy('id')
            ->limit(100)
            ->get(['id', 'tipo', 'entidad_id', 'created_at']);

        return response()->json([
            'success' => true,
            'message' => 'Cambios desde la versión indicada.',
            'data' => [
                'version' => (int) ($cambios->last()?->id ?? $since),
                'cambios' => $cambios,
            ],
        ]);
    }
}
