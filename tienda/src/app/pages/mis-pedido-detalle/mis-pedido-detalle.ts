import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiError } from '../../core/models/api-response';
import { MiPedidoDetalle } from '../../core/models/mi-pedido';
import { MiPedidoService } from '../../core/services/mi-pedido.service';
import {
  etiquetaEstadoPago,
  etiquetaEstadoPedido,
  formatearFecha,
} from '../../core/utils/pedido-formato';
import { formatearPrecio } from '../../core/utils/precio';

const INTERVALO_REFRESCO_MS = 8000;
const DELAYS_RESPALDO = [8000, 16000, 30000, 60000];
const ESTADOS_FINALES = ['completado', 'cancelado', 'devuelto'];

@Component({
  imports: [RouterLink],
  selector: 'app-mi-pedido-detalle',
  styleUrl: '../auth/auth-form.scss',
  templateUrl: './mis-pedido-detalle.html',
})
export class MiPedidoDetalleComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly pedidosService = inject(MiPedidoService);

  readonly pedido = signal<MiPedidoDetalle | null>(null);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);

  readonly formatearPrecio = formatearPrecio;
  readonly formatearFecha = formatearFecha;
  readonly etiquetaEstado = etiquetaEstadoPedido;
  readonly etiquetaPago = etiquetaEstadoPago;

  private numero = '';
  private refrescoTimer: ReturnType<typeof setTimeout> | null = null;
  private fallosRefresco = 0;
  private solicitud = 0;

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState !== 'visible' || !this.debeRefrescar()) {
      return;
    }
    this.cargar(true);
  };

  ngOnInit(): void {
    this.numero = this.route.snapshot.paramMap.get('numero') ?? '';

    if (!this.numero) {
      this.error.set('No encontramos ese pedido.');
      this.cargando.set(false);
      return;
    }

    this.cargar();
    window.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  ngOnDestroy(): void {
    this.cancelarRefresco();
    window.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  cargar(silencioso = false): void {
    if (!this.numero) {
      return;
    }

    if (!silencioso) {
      this.cargando.set(true);
      this.error.set(null);
    }

    const solicitud = ++this.solicitud;
    this.cancelarRefresco();

    this.pedidosService.detalle(this.numero).subscribe({
      next: (pedido) => {
        if (solicitud !== this.solicitud) {
          return;
        }
        this.pedido.set(pedido);
        this.cargando.set(false);
        this.error.set(null);
        this.fallosRefresco = 0;
        if (this.debeRefrescar()) {
          this.programarRefresco(INTERVALO_REFRESCO_MS);
        }
      },
      error: (err: ApiError) => {
        if (solicitud !== this.solicitud) {
          return;
        }
        this.cargando.set(false);
        if (!silencioso) {
          this.error.set(err.message ?? 'No pudimos cargar el pedido.');
          return;
        }
        this.fallosRefresco = Math.min(this.fallosRefresco + 1, DELAYS_RESPALDO.length - 1);
        if (this.debeRefrescar()) {
          this.programarRefresco(DELAYS_RESPALDO[this.fallosRefresco]);
        }
      },
    });
  }

  private programarRefresco(delay: number): void {
    this.cancelarRefresco();
    if (!this.debeRefrescar()) {
      return;
    }
    this.refrescoTimer = setTimeout(() => {
      this.refrescoTimer = null;
      if (!this.debeRefrescar()) {
        return;
      }
      if (document.hidden) {
        this.programarRefresco(INTERVALO_REFRESCO_MS);
        return;
      }
      this.cargar(true);
    }, delay);
  }

  private cancelarRefresco(): void {
    if (this.refrescoTimer !== null) {
      clearTimeout(this.refrescoTimer);
      this.refrescoTimer = null;
    }
  }

  private debeRefrescar(): boolean {
    const estado = this.pedido()?.estado ?? '';
    return !!estado && !ESTADOS_FINALES.includes(estado);
  }

  tieneDescuento(valor: string | number | null | undefined): boolean {
    return Number(valor ?? 0) > 0;
  }
}
