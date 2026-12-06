import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError } from '../../core/models/api-response';
import { MiPedido } from '../../core/models/mi-pedido';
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
  selector: 'app-mis-pedidos',
  styleUrl: '../auth/auth-form.scss',
  templateUrl: './mis-pedidos.html',
})
export class MisPedidosComponent implements OnInit, OnDestroy {
  private readonly pedidosService = inject(MiPedidoService);

  readonly pedidos = signal<MiPedido[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly pagina = signal(1);
  readonly ultimaPagina = signal(1);
  readonly total = signal(0);

  readonly formatearPrecio = formatearPrecio;
  readonly formatearFecha = formatearFecha;
  readonly etiquetaEstado = etiquetaEstadoPedido;
  readonly etiquetaPago = etiquetaEstadoPago;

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
    this.cargar();
    window.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  ngOnDestroy(): void {
    this.cancelarRefresco();
    window.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  cargar(silencioso = false): void {
    if (!silencioso) {
      this.cargando.set(true);
      this.error.set(null);
    }

    const solicitud = ++this.solicitud;
    this.cancelarRefresco();

    this.pedidosService.listar(this.pagina()).subscribe({
      next: (res) => {
        if (solicitud !== this.solicitud) {
          return;
        }
        this.pedidos.set(res.items);
        this.ultimaPagina.set(res.last_page);
        this.total.set(res.total);
        this.cargando.set(false);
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
          this.error.set(err.message ?? 'No pudimos cargar tus pedidos.');
          return;
        }
        this.fallosRefresco = Math.min(this.fallosRefresco + 1, DELAYS_RESPALDO.length - 1);
        if (this.debeRefrescar()) {
          this.programarRefresco(DELAYS_RESPALDO[this.fallosRefresco]);
        }
      },
    });
  }

  irA(pagina: number): void {
    if (pagina < 1 || pagina > this.ultimaPagina() || pagina === this.pagina()) {
      return;
    }
    this.pagina.set(pagina);
    this.cargar();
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
    return this.pedidos().some((pedido) => !ESTADOS_FINALES.includes(pedido.estado));
  }
}
