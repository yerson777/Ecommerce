import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { formatearFecha as formatearFechaCompartida, formatearMoneda } from '../../core/utils/formato';
import { Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { interval, debounceTime, distinctUntilChanged, switchMap, catchError, of, map, Subject, Subscription, filter } from 'rxjs';
import { FormsModule } from '@angular/forms';
import {
  ETIQUETA_ESTADO_PEDIDO,
  ETIQUETA_ESTADO_PAGO_PEDIDO,
  TONO_ESTADO_PEDIDO,
  TONO_ESTADO_PAGO_PEDIDO,
  EstadoPedido,
  EstadoPagoPedido,
  Pedido,
} from '../../core/models/pedido';
import { ETIQUETA_ESTADO_PAGO, EstadoPago, MetodoPagoRef, Pago } from '../../core/models/pago';
import { Paginated } from '../../core/models/paginated';
import { PagosService } from '../../core/services/pagos.service';
import { EventosService, EventoTiempoReal } from '../../core/services/eventos.service';
import { PedidosService } from '../../core/services/pedidos.service';
import { ToastService } from '../../core/services/toast.service';
import { BadgeComponent } from '../../shared/components/badge/badge';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state';
import { IconComponent } from '../../shared/components/icon/icon';
import { ModalComponent } from '../../shared/components/modal/modal';
import { NotificationCenterComponent } from '../../shared/components/notification-center/notification-center';
import { PaginatorComponent } from '../../shared/components/paginator/paginator';
import { SpinnerComponent } from '../../shared/components/spinner/spinner';
import { RegistroPagoModalComponent } from '../pagos/registro-pago-modal';

interface TransicionObjetivo {
  pedido: Pedido;
  estado: EstadoPedido;
}

function esEstadoTransicionable(estado: string): estado is EstadoPedido {
  return ['pendiente', 'confirmado', 'cancelado', 'completado', 'devuelto'].includes(estado);
}

function esEstadoPago(estado: string): estado is EstadoPagoPedido {
  return ['pendiente', 'parcial', 'pagado', 'cancelado', 'reembolsado'].includes(estado);
}

const TIPOS_PEDIDO = [
  'pedido_creado',
  'pedido_confirmado',
  'pedido_cancelado',
  'pedido_completado',
  'pedido_devuelto',
  'pedido_estado_cambiado',
];

@Component({
  imports: [
    FormsModule,
    BadgeComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    IconComponent,
    ModalComponent,
    NotificationCenterComponent,
    PaginatorComponent,
    SpinnerComponent,
    RegistroPagoModalComponent,
  ],
  selector: 'app-pedidos',
  standalone: true,
  styleUrl: './pedidos.scss',
  templateUrl: './pedidos.html',
})
export class PedidosComponent implements OnInit {
  private readonly pedidosService = inject(PedidosService);
  private readonly pagosService = inject(PagosService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly eventos = inject(EventosService);

  readonly filtros = signal({
    busqueda: '',
    estado: '' as '' | EstadoPedido,
    fecha_desde: '',
    fecha_hasta: '',
  });

  readonly resultados = signal<Paginated<Pedido> | null>(null);
  readonly cargando = signal(true);
  readonly pagina = signal(1);

  readonly detalle = signal<Pedido | null>(null);
  readonly detalleAbierto = signal(false);
  readonly detalleCargando = signal(false);
  readonly transicion = signal<TransicionObjetivo | null>(null);
  readonly transicionando = signal(false);

  readonly devolucionAbierta = signal(false);
  readonly devolviendo = signal(false);
  readonly motivo = signal('');

  readonly metodos = signal<MetodoPagoRef[]>([]);
  readonly registroPagoAbierto = signal(false);

  private readonly buscar$ = new Subject<string>();
  private buscarSubscription: Subscription | null = null;

  readonly perPage = 10;

  readonly paginaHistorial = signal(1);
  readonly perPageHistorial = signal(5);

  readonly totalHistorial = computed(() => this.detalle()?.historial?.length ?? 0);
  readonly lastPageHistorial = computed(() => Math.ceil(this.totalHistorial() / this.perPageHistorial()));
  readonly historialPaginado = computed(() => {
    const historial = this.detalle()?.historial ?? [];
    const inicio = (this.paginaHistorial() - 1) * this.perPageHistorial();
    return historial.slice(inicio, inicio + this.perPageHistorial());
  });

  ngOnInit(): void {
    this.cargarMetodos();
    this.cargar();
    this.aplicarRefrescoAutomatico();

    this.escucharEventos();

    effect(() => {
      const lastPage = this.lastPageHistorial();
      if (this.paginaHistorial() > lastPage && lastPage >= 1) {
        this.paginaHistorial.set(lastPage);
      }
    }, { allowSignalWrites: true });

    this.buscarSubscription = this.buscar$
      .pipe(
        debounceTime(400),
        distinctUntilChanged(),
        switchMap(texto => this.ejecutarBusqueda(texto))
      )
      .subscribe({
        next: () => {},
        error: () => {},
      });
  }

  ngOnDestroy(): void {
    this.buscarSubscription?.unsubscribe();
  }

  onTextoBusqueda(): void {
    const texto = this.filtros().busqueda?.trim() || '';
    if (texto === '' || texto.length >= 2) {
      this.buscar$.next(texto);
    }
  }

  private ejecutarBusqueda(texto: string): import('rxjs').Observable<any> {
    this.cargando.set(true);
    this.pagina.set(1);
    return this.pedidosService.listar({
      busqueda: texto || undefined,
      estado: this.filtros().estado || null,
      fecha_desde: this.filtros().fecha_desde || null,
      fecha_hasta: this.filtros().fecha_hasta || null,
      page: this.pagina(),
      per_page: this.perPage,
    }).pipe(
      map(res => {
        this.cargando.set(false);
        if (res.success && res.data) {
          this.resultados.set(res.data);
        }
      }),
      catchError(err => {
        this.cargando.set(false);
        this.toast.error(err.message ?? 'No se pudieron cargar los pedidos.');
        return of(null);
      })
    );
  }

  private cargarMetodos(): void {
    this.pagosService.metodosPago().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.metodos.set(res.data);
        }
      },
      error: () => undefined,
    });
  }

  abrirRegistroPago(): void {
    this.registroPagoAbierto.set(true);
  }

  cerrarRegistroPago(): void {
    this.registroPagoAbierto.set(false);
  }

  onPagoRegistrado(pago: Pago): void {
    this.registroPagoAbierto.set(false);
    this.toast.success(`Pago ${pago.numero_pago} registrado.`);
    const detalle = this.detalle();
    this.cargar();
    if (detalle) {
      this.verDetalle(detalle);
    }
  }

  imprimirComprobante(): void {
    document.body.classList.add('printeando-comprobante');
    window.print();
    document.body.classList.remove('printeando-comprobante');
  }

  private aplicarRefrescoAutomatico(): void {
    interval(30000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.cargando()) {
          this.cargar();
        }
      });
  }

  private escucharEventos(): void {
    this.eventos.on()
      .pipe(
        filter((evt: EventoTiempoReal) => TIPOS_PEDIDO.includes(evt.tipo)),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (!this.cargando()) {
          this.cargar();
        }
      });
  }

  onBuscar(): void {
    this.pagina.set(1);
    this.cargar();
  }

  limpiarFiltros(): void {
    this.filtros.set({ busqueda: '', estado: '', fecha_desde: '', fecha_hasta: '' });
    this.onBuscar();
  }

  onPagina(nueva: number): void {
    this.pagina.set(nueva);
    this.cargar();
  }

  onPaginaHistorial(nueva: number): void {
    this.paginaHistorial.set(nueva);
  }

  private cargar(): void {
    const f = this.filtros();

    this.cargando.set(true);

    this.pedidosService
      .listar({
        busqueda: f.busqueda || undefined,
        estado: f.estado || null,
        fecha_desde: f.fecha_desde || null,
        fecha_hasta: f.fecha_hasta || null,
        page: this.pagina(),
        per_page: this.perPage,
      })
      .subscribe({
        next: (res) => {
          this.cargando.set(false);
          if (res.success && res.data) {
            this.resultados.set(res.data);
          }
        },
        error: (err) => {
          this.cargando.set(false);
          this.toast.error(err.message ?? 'No se pudieron cargar los pedidos.');
        },
      });
  }

  verDetalle(pedido: Pedido): void {
    this.detalleAbierto.set(true);
    this.detalleCargando.set(true);
    this.detalle.set(null);
    this.paginaHistorial.set(1);

    this.pedidosService.detalle(pedido.id).subscribe({
      next: (res) => {
        this.detalleCargando.set(false);
        if (res.success && res.data) {
          this.detalle.set(res.data);
          this.paginaHistorial.set(1);
        }
      },
      error: (err) => {
        this.detalleCargando.set(false);
        this.toast.error(err.message ?? 'No se pudo cargar el detalle.');
      },
    });
  }

  cerrarDetalle(): void {
    this.detalleAbierto.set(false);
    this.detalle.set(null);
  }

  pedirTransicion(estado: string): void {
    const detalle = this.detalle();
    if (!detalle || this.transicion()) {
      return;
    }
    this.transicion.set({ pedido: detalle, estado: estado as EstadoPedido });
  }

  textoTituloTransicion(): string {
    const transicion = this.transicion();
    if (!transicion) {
      return '';
    }
    if (transicion.estado === 'confirmado') {
      return 'Confirmar pedido';
    }
    if (transicion.estado === 'completado') {
      return 'Completar pedido';
    }
    return 'Cancelar pedido';
  }

  textoMensajeTransicion(): string {
    const transicion = this.transicion();
    if (!transicion) {
      return '';
    }
    const numero = transicion.pedido.numero_pedido;
    if (transicion.estado === 'confirmado') {
      return `Se confirmará el pedido ${numero}. Las prendas permanecen reservadas hasta completarlo.`;
    }
    if (transicion.estado === 'completado') {
      return `El pedido ${numero} pasará a Completado: se registrará la venta con los precios históricos y las prendas quedarán marcadas como vendidas. Si no está totalmente pagado, la venta quedará con saldo pendiente. Esta acción no se puede deshacer porque el comprobante queda registrado como venta definitiva.`;
    }
    return `¿Seguro que querés cancelar el pedido ${numero}? Se liberarán las prendas reservadas y se anularán los pagos pendientes. Los pagos confirmados impiden cancelar: en ese caso usá Devolución.`;
  }

  etiquetaConfirmar(): string {
    return this.transicion()?.estado === 'cancelado' ? 'Cancelar pedido' : 'Confirmar';
  }

  confirmarTransicion(): void {
    const transicion = this.transicion();
    if (!transicion || this.transicionando()) {
      return;
    }

    this.transicionando.set(true);
    this.pedidosService.cambiarEstado(transicion.pedido.id, transicion.estado).subscribe({
      next: () => {
        this.transicionando.set(false);
        this.transicion.set(null);
        this.toast.success('Estado del pedido actualizado.');
        this.cargar();
        this.verDetalle(transicion.pedido);
      },
      error: (err) => {
        this.transicionando.set(false);
        this.toast.error(err.message ?? 'No se pudo actualizar el estado.');
      },
    });
  }

  cancelarTransicion(): void {
    this.transicion.set(null);
  }

  etiquetaEstado(estado: string): string {
    if (esEstadoTransicionable(estado)) {
      return ETIQUETA_ESTADO_PEDIDO[estado];
    }
    return estado;
  }

  tonoEstado(estado: string): string {
    if (esEstadoTransicionable(estado)) {
      return TONO_ESTADO_PEDIDO[estado];
    }
    return 'neutral';
  }

  abrirDevolucion(): void {
    this.motivo.set('');
    this.devolucionAbierta.set(true);
  }

  cerrarDevolucion(): void {
    if (this.devolviendo()) {
      return;
    }
    this.devolucionAbierta.set(false);
  }

  montoSugeridoDevolucion(): number {
    const detalle = this.detalle();
    if (!detalle) {
      return 0;
    }
    return Math.min(parseFloat(detalle.total_pagado ?? '0'), parseFloat(detalle.total ?? '0'));
  }

  confirmarDevolucion(): void {
    const detalle = this.detalle();
    if (!detalle || this.devolviendo()) {
      return;
    }
    const motivo = this.motivo().trim();
    if (!motivo) {
      this.toast.error('Indicá el motivo de la devolución.');
      return;
    }

    this.devolviendo.set(true);
    this.pedidosService
      .devolver(detalle.id, { motivo, monto_reembolso: this.montoSugeridoDevolucion() })
      .subscribe({
        next: () => {
          this.devolviendo.set(false);
          this.devolucionAbierta.set(false);
          this.toast.success('Devolución registrada correctamente.');
          this.cargar();
          this.verDetalle(detalle);
        },
        error: (err) => {
          this.devolviendo.set(false);
          this.toast.error(err.message ?? 'No se pudo registrar la devolución.');
        },
      });
  }

  readonly moneda = formatearMoneda;

  descuentoPositivo(descuento: string | number | null | undefined): boolean {
    return parseFloat(String(descuento ?? '0')) > 0;
  }

  tieneSaldoPendiente(): boolean {
    return parseFloat(String(this.detalle()?.saldo_pendiente ?? '0')) > 0;
  }

  tienePagosCompletados(): boolean {
    return parseFloat(String(this.detalle()?.total_pagado ?? '0')) > 0;
  }

  readonly formatearFecha = formatearFechaCompartida;

  formatearFechaHora(fecha: string | null | undefined): string {
    if (!fecha) {
      return '—';
    }
    return new Date(fecha).toLocaleString('es-AR');
  }

  etiquetaEstadoPago(estado: string): string {
    return esEstadoPago(estado) ? ETIQUETA_ESTADO_PAGO_PEDIDO[estado] : estado;
  }

  etiquetaEstadoPagoDetalle(estado: string): string {
    if (estado === 'completado') {
      return 'Confirmado';
    }
    return esEstadoPagoDetalle(estado) ? ETIQUETA_ESTADO_PAGO[estado] : estado;
  }

  tonoEstadoPago(estado: string): string {
    return esEstadoPago(estado) ? TONO_ESTADO_PAGO_PEDIDO[estado] : 'neutral';
  }
}

function esEstadoPagoDetalle(estado: string): estado is EstadoPago {
  return ['pendiente', 'completado', 'anulado', 'reembolsado'].includes(estado);
}