import { Component, OnInit, OnDestroy, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { PedidoPublico } from '../../core/models/pedido';
import { ConfiguracionService } from '../../core/services/configuracion.service';
import { CatalogoService } from '../../core/services/catalogo.service';
import { cartelEstadoPedido, pedidoPagado } from '../../core/utils/estado-pedido';
import { formatearPrecio } from '../../core/utils/precio';

const STORAGE_KEY = 'everly_ultimo_pedido';
const STORAGE_AVISOS_KEY = 'everly_ultimo_pedido_avisos';
const INTERVALO_REFRESCO_MS = 8000;
const DELAYS_RESPALDO = [8000, 16000, 30000, 60000];

@Component({
  imports: [CommonModule, RouterLink],
  selector: 'app-confirmacion',
  styleUrl: './confirmacion.scss',
  templateUrl: './confirmacion.html',
})
export class ConfirmacionComponent implements OnInit, OnDestroy {
  readonly order = signal<PedidoPublico | null>(null);
  avisos: string[] = [];

  private readonly catalogo = inject(CatalogoService);
  readonly estadoPedido = computed(() => this.order()?.estado ?? 'pendiente');
  readonly pagoCompletado = computed(() => pedidoPagado(this.order()));
  readonly cartel = computed(() =>
    cartelEstadoPedido(this.estadoPedido(), this.pagoCompletado(), 'confirmacion'),
  );
  readonly duracionReservaHoras = computed(() => this.config.datos().duracion_reserva_horas ?? 24);
  private refrescoTimer: ReturnType<typeof setTimeout> | null = null;
  private fallosRefresco = 0;
  private solicitudEstado = 0;

  constructor(
    private readonly router: Router,
    private readonly config: ConfiguracionService,
  ) {}

  ngOnInit(): void {
    const navegacion = this.router.getCurrentNavigation();
    const delEstado = navegacion?.extras.state?.['order'] as PedidoPublico | undefined;
    const avisosEstado = navegacion?.extras.state?.['avisos'] as string[] | undefined;

    this.order.set(delEstado ?? this.leerAlmacenado());
    this.avisos = avisosEstado ?? this.leerAvisos();

    if (!this.order()) {
      this.router.navigate(['/']);
      return;
    }

    this.consultarEstado();
    this.iniciarRefresco();
    this.iniciarListenerVisibilidad();
  }

  ngOnDestroy(): void {
    this.cancelarRefresco();
    window.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onVisibilityChange: () => void = () => {};

  private leerAvisos(): string[] {
    try {
      const crudo = sessionStorage.getItem(STORAGE_AVISOS_KEY);
      if (!crudo) {
        return [];
      }
      const datos: unknown = JSON.parse(crudo);
      return Array.isArray(datos) ? (datos as string[]) : [];
    } catch {
      return [];
    }
  }

  private leerAlmacenado(): PedidoPublico | null {
    try {
      const crudo = sessionStorage.getItem(STORAGE_KEY);

      if (!crudo) {
        return null;
      }

      const datos: unknown = JSON.parse(crudo);

      if (typeof datos === 'object' && datos !== null && 'numero_pedido' in datos) {
        return datos as PedidoPublico;
      }
    } catch {
      // Sin datos almacenados o JSON corrupto.
    }

    return null;
  }

  private consultarEstado(programarSiguiente = false): void {
    const numeroPedido = this.order()?.numero_pedido;
    if (!numeroPedido) {
      return;
    }

    const solicitud = ++this.solicitudEstado;
    this.cancelarRefresco();

    this.catalogo.seguirPedido(numeroPedido).subscribe({
      next: (res) => {
        if (solicitud !== this.solicitudEstado) {
          return;
        }
        this.fallosRefresco = 0;
        if (res.success && res.data) {
          this.order.set(res.data);
        }
        if (!this.debeRefrescar()) {
          this.cancelarRefresco();
          return;
        }
        if (programarSiguiente) {
          this.programarRefresco(INTERVALO_REFRESCO_MS);
        }
      },
      error: () => {
        if (solicitud !== this.solicitudEstado) {
          return;
        }
        this.fallosRefresco = Math.min(this.fallosRefresco + 1, DELAYS_RESPALDO.length - 1);
        if (programarSiguiente) {
          this.programarRefresco(DELAYS_RESPALDO[this.fallosRefresco]);
        }
      },
    });
  }

  private iniciarRefresco(): void {
    this.programarRefresco(INTERVALO_REFRESCO_MS);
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
    const estado: string = this.estadoPedido();
    return estado !== 'completado' && estado !== 'cancelado' && estado !== 'devuelto';
  }

  private iniciarListenerVisibilidad(): void {
    this.onVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || !this.debeRefrescar()) {
        return;
      }
      this.consultarEstado(true);
    };
    window.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  readonly formatearPrecio = formatearPrecio;

  imprimir(): void {
    const codigo = this.order()?.numero_pedido ?? '';
    const titleAnterior = document.title;
    document.title = `Pedido ${codigo}`;
    document.body.classList.add('imprimiendo-pedido');

    const afterPrint = () => {
      document.body.classList.remove('imprimiendo-pedido');
      document.title = titleAnterior;
      window.removeEventListener('afterprint', afterPrint);
    };
    window.addEventListener('afterprint', afterPrint);
    window.print();
  }

  enviarWhatsApp(): void {
    const pedido = this.order();
    if (!pedido) {
      return;
    }

    const detalle = (pedido.items ?? [])
      .map((item) => {
        const talle = item.producto_talla ? ` · Talla ${item.producto_talla}` : '';
        return `  \u{1F6CD}\u{FE0F} ${item.producto_nombre}${talle} — ${formatearPrecio(item.precio_unitario)}`;
      })
      .join('\n');

    const cliente = pedido.cliente;
    const direccion = [cliente?.ciudad, cliente?.direccion].filter(Boolean).join(', ');

    const mensaje = [
      '\u{2728} ¡Hola! \u{2728}',
      'Quiero confirmar mi compra \u{1F6CD}\u{FE0F}\u{1F49D}',
      '',
      '\u{1F4E6} *Número de pedido:*',
      `   ${pedido.numero_pedido}`,
      '',
      '\u{1F6D2} *Datos del cliente:*',
      `   \u{1F464} *Nombre:* ${cliente?.nombre ?? ''}`,
      `   \u{1F4DE} *Teléfono:* ${cliente?.telefono ?? ''}`,
      `   \u{1F4CD} *Dirección:* ${direccion || '—'}`,
      '',
      '\u{1F9FE} *Detalle de mi pedido:*',
      detalle,
      '',
      '\u{1F4B0} *Resumen:*',
      `   \u{1F4B5} Subtotal: ${formatearPrecio(pedido.subtotal)}`,
      `   \u{1F69A} Envío (${pedido.metodo_entrega ?? '—'}): ${formatearPrecio(pedido.costo_envio)}`,
      `   \u{1F389} *Total: ${formatearPrecio(pedido.total)}*`,
      '',
      `\u{1F4B3} *Pago:* ${pedido.metodo_pago ?? '—'} (comprobante adjunto \u{1F4CE})`,
      `\u{1F69B} *Entrega:* ${pedido.metodo_entrega ?? '—'}`,
      '',
      pedido.comprobante_url
        ? `Adjunto la foto del comprobante \u{1F4CE}: ${pedido.comprobante_url}`
        : 'Adjunto la foto del comprobante en este chat \u{1F64F}',
      '',
      '¡Muchas gracias! \u{1F496}',
      'Espero que disfrutes tus prendas \u{2728}\u{1F970}',
    ].join('\n');

    window.open(
      `https://api.whatsapp.com/send?phone=${this.config.whatsapp()}&text=${encodeURIComponent(mensaje)}`,
      '_blank',
      'noopener',
    );
  }
}
