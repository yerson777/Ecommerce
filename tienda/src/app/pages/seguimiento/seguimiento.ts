import { Component, OnDestroy, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CatalogoService } from '../../core/services/catalogo.service';
import { PedidoPublico } from '../../core/models/pedido';
import { CartelEstadoPedido, cartelEstadoPedido, pedidoPagado } from '../../core/utils/estado-pedido';
import { formatearPrecio } from '../../core/utils/precio';

const INTERVALO_REFRESCO_MS = 8000;
const DELAYS_RESPALDO = [8000, 16000, 30000, 60000];

@Component({
  imports: [CommonModule, FormsModule],
  selector: 'app-seguimiento',
  styleUrl: './seguimiento.scss',
  templateUrl: './seguimiento.html',
})
export class SeguimientoComponent implements OnInit, OnDestroy {
  private readonly catalogo = inject(CatalogoService);
  private readonly cdr = inject(ChangeDetectorRef);

  numero = '';
  pedido: PedidoPublico | null = null;
  buscando = false;
  error: string | null = null;

  private refrescoTimer: ReturnType<typeof setTimeout> | null = null;
  private fallosRefresco = 0;
  private solicitudEstado = 0;

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState !== 'visible' || !this.debeRefrescar()) {
      return;
    }
    this.consultarEstado(true);
  };

  ngOnInit(): void {
    window.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  ngOnDestroy(): void {
    this.cancelarRefresco();
    window.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  buscar(): void {
    const numero = this.numero.trim();

    if (!numero || this.buscando) {
      return;
    }

    this.buscando = true;
    this.error = null;
    this.pedido = null;
    this.cdr.markForCheck();

    this.consultarEstado(false);
  }

  private consultarEstado(programarSiguiente: boolean): void {
    const numero = this.pedido?.numero_pedido ?? this.numero.trim();
    if (!numero) {
      return;
    }

    const solicitud = ++this.solicitudEstado;
    this.cancelarRefresco();

    this.catalogo.seguirPedido(numero).subscribe({
      next: (res) => {
        if (solicitud !== this.solicitudEstado) {
          return;
        }
        this.fallosRefresco = 0;
        this.buscando = false;
        if (res.success && res.data) {
          this.pedido = res.data;
          this.error = null;
        } else if (!programarSiguiente) {
          this.error =
            res.message ?? 'No encontramos un pedido con ese código. Revisalo e intentá de nuevo.';
        }
        this.cdr.markForCheck();
        if (this.debeRefrescar()) {
          this.programarRefresco(INTERVALO_REFRESCO_MS);
        }
      },
      error: (err) => {
        if (solicitud !== this.solicitudEstado) {
          return;
        }
        this.buscando = false;
        if (!programarSiguiente) {
          this.error =
            err.message ?? 'No encontramos un pedido con ese código. Revisalo e intentá de nuevo.';
          this.cdr.markForCheck();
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
      this.consultarEstado(true);
    }, delay);
  }

  private cancelarRefresco(): void {
    if (this.refrescoTimer !== null) {
      clearTimeout(this.refrescoTimer);
      this.refrescoTimer = null;
    }
  }

  private debeRefrescar(): boolean {
    const estado: string = this.pedido?.estado ?? '';
    return !!estado && estado !== 'completado' && estado !== 'cancelado' && estado !== 'devuelto';
  }

  cartel(): CartelEstadoPedido {
    return cartelEstadoPedido(
      this.pedido?.estado ?? '',
      pedidoPagado(this.pedido),
      'seguimiento',
    );
  }

  readonly formatearPrecio = formatearPrecio;
}
