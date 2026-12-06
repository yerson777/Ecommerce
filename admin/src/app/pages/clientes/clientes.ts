import { Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formatearFecha as formatearFechaCompartida, formatearMoneda } from '../../core/utils/formato';
import {
  Cliente,
  ClienteDuplicadoRef,
  ClienteFiltro,
  ETIQUETA_FILTRO_CLIENTE,
} from '../../core/models/cliente';
import {
  ETIQUETA_ESTADO_DEVOLUCION,
  TONO_ESTADO_DEVOLUCION,
} from '../../core/models/devolucion';
import { Paginated } from '../../core/models/paginated';
import { ETIQUETA_ESTADO_PEDIDO, TONO_ESTADO_PEDIDO, EstadoPedido } from '../../core/models/pedido';
import { ETIQUETA_ESTADO_RESERVA, TONO_ESTADO_RESERVA } from '../../core/models/reserva';
import { ETIQUETA_ESTADO_VENTA, TONO_ESTADO_VENTA } from '../../core/models/venta';
import { ClientesService } from '../../core/services/clientes.service';
import { CambioEvento, CambiosService } from '../../core/services/cambios.service';
import { ToastService } from '../../core/services/toast.service';
import { enlaceWhatsApp } from '../../core/utils/whatsapp';
import { BadgeComponent } from '../../shared/components/badge/badge';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state';
import { ModalComponent } from '../../shared/components/modal/modal';
import { NotificationCenterComponent } from '../../shared/components/notification-center/notification-center';
import { PaginatorComponent } from '../../shared/components/paginator/paginator';
import { SpinnerComponent } from '../../shared/components/spinner/spinner';
import { ClienteFormModalComponent } from './cliente-form-modal';
import { ClientesDuplicadosModalComponent } from './clientes-duplicados-modal';
import { debounceTime, distinctUntilChanged, switchMap, catchError, of, map, Subject, Subscription, filter } from 'rxjs';

interface OpcionFiltro {
  valor: ClienteFiltro;
  etiqueta: string;
}

function esEstadoPedido(estado: string): estado is EstadoPedido {
  return estado in ETIQUETA_ESTADO_PEDIDO;
}

@Component({
  imports: [
    FormsModule,
    RouterLink,
    BadgeComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    ModalComponent,
    NotificationCenterComponent,
    PaginatorComponent,
    SpinnerComponent,
    ClienteFormModalComponent,
    ClientesDuplicadosModalComponent,
  ],
  selector: 'app-clientes',
  standalone: true,
  styleUrl: './clientes.scss',
  templateUrl: './clientes.html',
})
export class ClientesComponent implements OnInit {
  private readonly clientesService = inject(ClientesService);
  private readonly toast = inject(ToastService);
  private readonly cambios = inject(CambiosService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filtros = signal({ busqueda: '', filtro: '' as ClienteFiltro });

  readonly opcionesFiltro: OpcionFiltro[] = [
    { valor: '', etiqueta: 'Todos' },
    ...(Object.keys(ETIQUETA_FILTRO_CLIENTE) as Exclude<ClienteFiltro, ''>[]).map((valor) => ({
      valor,
      etiqueta: ETIQUETA_FILTRO_CLIENTE[valor],
    })),
  ];

  readonly resultados = signal<Paginated<Cliente> | null>(null);
  readonly cargando = signal(true);
  readonly pagina = signal(1);

  readonly detalle = signal<Cliente | null>(null);
  readonly detalleAbierto = signal(false);
  readonly detalleCargando = signal(false);

  readonly paginaPedidos = signal(1);
  readonly perPagePedidos = signal(5);

  readonly paginaVentas = signal(1);
  readonly perPageVentas = signal(5);

  readonly paginaReservas = signal(1);
  readonly perPageReservas = signal(5);

  readonly totalPedidos = computed(() => this.detalle()?.pedidos?.length ?? 0);
  readonly lastPagePedidos = computed(() => Math.ceil(this.totalPedidos() / this.perPagePedidos()));
  readonly pedidosPaginados = computed(() => {
    const pedidos = this.detalle()?.pedidos ?? [];
    const inicio = (this.paginaPedidos() - 1) * this.perPagePedidos();
    return pedidos.slice(inicio, inicio + this.perPagePedidos());
  });

  readonly totalVentas = computed(() => this.detalle()?.ventas?.length ?? 0);
  readonly lastPageVentas = computed(() => Math.ceil(this.totalVentas() / this.perPageVentas()));
  readonly ventasPaginadas = computed(() => {
    const ventas = this.detalle()?.ventas ?? [];
    const inicio = (this.paginaVentas() - 1) * this.perPageVentas();
    return ventas.slice(inicio, inicio + this.perPageVentas());
  });

  readonly totalReservas = computed(() => this.detalle()?.reservas?.length ?? 0);
  readonly lastPageReservas = computed(() => Math.ceil(this.totalReservas() / this.perPageReservas()));
  readonly reservasPaginadas = computed(() => {
    const reservas = this.detalle()?.reservas ?? [];
    const inicio = (this.paginaReservas() - 1) * this.perPageReservas();
    return reservas.slice(inicio, inicio + this.perPageReservas());
  });

  readonly paginaDevoluciones = signal(1);
  readonly perPageDevoluciones = signal(5);

  readonly totalDevoluciones = computed(() => this.detalle()?.devoluciones?.length ?? 0);
  readonly lastPageDevoluciones = computed(() => Math.ceil(this.totalDevoluciones() / this.perPageDevoluciones()));
  readonly devolucionesPaginadas = computed(() => {
    const devoluciones = this.detalle()?.devoluciones ?? [];
    const inicio = (this.paginaDevoluciones() - 1) * this.perPageDevoluciones();
    return devoluciones.slice(inicio, inicio + this.perPageDevoluciones());
  });

  readonly modalFormulario = signal<{ abierto: boolean; cliente: Cliente | null }>({
    abierto: false,
    cliente: null,
  });

  readonly modalDuplicados = signal(false);
  readonly duplicados = signal<ClienteDuplicadoRef[][]>([]);
  readonly duplicadosCargando = signal(false);

  eliminarObjetivo: Cliente | null = null;
  bloqueoObjetivo: Cliente | null = null;

  private readonly buscar$ = new Subject<string>();
  private buscarSubscription: Subscription | null = null;

  readonly perPage = 10;

  constructor() {
    effect(() => {
      const lastPage = this.lastPagePedidos();
      if (this.paginaPedidos() > lastPage && lastPage >= 1) {
        this.paginaPedidos.set(lastPage);
      }
    });

    effect(() => {
      const lastPage = this.lastPageVentas();
      if (this.paginaVentas() > lastPage && lastPage >= 1) {
        this.paginaVentas.set(lastPage);
      }
    });

    effect(() => {
      const lastPage = this.lastPageReservas();
      if (this.paginaReservas() > lastPage && lastPage >= 1) {
        this.paginaReservas.set(lastPage);
      }
    });

    effect(() => {
      const lastPage = this.lastPageDevoluciones();
      if (this.paginaDevoluciones() > lastPage && lastPage >= 1) {
        this.paginaDevoluciones.set(lastPage);
      }
    });
  }

  ngOnInit(): void {
    this.cargar();
    this.escucharCambios();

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

  private escucharCambios(): void {
    this.cambios.cambios$
      .pipe(
        filter((cambios: CambioEvento[]) => cambios.some((cambio) => cambio.tipo.startsWith('cliente_'))),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (!this.cargando()) {
          this.cargar();
        }
      });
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
    return this.clientesService.listar({
      busqueda: texto || undefined,
      filtro: this.filtros().filtro || undefined,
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
        this.toast.error(err.message ?? 'No se pudieron cargar los clientes.');
        return of(null);
      })
    );
  }

  onBuscar(): void {
    this.pagina.set(1);
    this.cargar();
  }

  setFiltro(valor: ClienteFiltro): void {
    this.filtros.update((f) => ({ ...f, filtro: valor }));
    this.onBuscar();
  }

  limpiarFiltros(): void {
    this.filtros.set({ busqueda: '', filtro: '' });
    this.onBuscar();
  }

  onPagina(nueva: number): void {
    this.pagina.set(nueva);
    this.cargar();
  }

  onPaginaPedidos(nueva: number): void {
    this.paginaPedidos.set(nueva);
  }

  onPaginaVentas(nueva: number): void {
    this.paginaVentas.set(nueva);
  }

  onPaginaReservas(nueva: number): void {
    this.paginaReservas.set(nueva);
  }

  onPaginaDevoluciones(nueva: number): void {
    this.paginaDevoluciones.set(nueva);
  }

  private cargar(): void {
    const f = this.filtros();

    this.cargando.set(true);

    this.clientesService
      .listar({
        busqueda: f.busqueda || undefined,
        filtro: f.filtro || undefined,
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
          this.toast.error(err.message ?? 'No se pudieron cargar los clientes.');
        },
      });
  }

  verDetalle(cliente: Cliente): void {
    this.detalleAbierto.set(true);
    this.detalleCargando.set(true);
    this.detalle.set(null);
    this.paginaPedidos.set(1);
    this.paginaVentas.set(1);
    this.paginaReservas.set(1);
    this.paginaDevoluciones.set(1);

    this.clientesService.detalle(cliente.id).subscribe({
      next: (res) => {
        this.detalleCargando.set(false);
        if (res.success && res.data) {
          this.detalle.set(res.data);
          this.paginaPedidos.set(1);
          this.paginaVentas.set(1);
          this.paginaReservas.set(1);
          this.paginaDevoluciones.set(1);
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

  nuevoCliente(): void {
    this.modalFormulario.set({ abierto: true, cliente: null });
  }

  editarCliente(cliente: Cliente): void {
    this.detalleAbierto.set(false);
    this.modalFormulario.set({ abierto: true, cliente });
  }

  cerrarFormulario(): void {
    this.modalFormulario.set({ abierto: false, cliente: null });
  }

  onGuardado(): void {
    this.cerrarFormulario();
    this.cargar();
  }

  solicitarEliminar(cliente: Cliente): void {
    this.cerrarFormulario();
    this.detalleAbierto.set(false);
    this.eliminarObjetivo = cliente;
  }

  confirmarEliminar(): void {
    const cliente = this.eliminarObjetivo;
    if (!cliente) {
      return;
    }

    this.clientesService.eliminar(cliente.id).subscribe({
      next: (res) => {
        this.eliminarObjetivo = null;
        if (res.success) {
          this.toast.success('Cliente eliminado.');
          this.cargar();
        }
      },
      error: (err) => {
        this.eliminarObjetivo = null;
        this.toast.error(err.message ?? 'No se pudo eliminar el cliente.');
      },
    });
  }

  solicitarBloqueo(cliente: Cliente): void {
    this.bloqueoObjetivo = cliente;
  }

  confirmarBloqueo(): void {
    const cliente = this.bloqueoObjetivo;
    if (!cliente) {
      return;
    }

    this.bloqueoObjetivo = null;
    this.cambiarBloqueo(cliente, true);
  }

  desbloquear(cliente: Cliente): void {
    this.cambiarBloqueo(cliente, false);
  }

  private cambiarBloqueo(cliente: Cliente, bloqueado: boolean): void {
    this.clientesService.actualizar(cliente.id, { bloqueado }).subscribe({
      next: (res) => {
        if (res.success) {
          this.toast.success(bloqueado ? 'Cliente bloqueado.' : 'Cliente desbloqueado.');
          this.cargar();
          if (this.detalleAbierto() && this.detalle()?.id === cliente.id) {
            this.verDetalle(cliente);
          }
        }
      },
      error: (err) => {
        this.toast.error(err.message ?? 'No se pudo actualizar el estado del cliente.');
      },
    });
  }

  abrirDuplicados(): void {
    this.modalDuplicados.set(true);
    this.cargarDuplicados();
  }

  cerrarDuplicados(): void {
    this.modalDuplicados.set(false);
  }

  private cargarDuplicados(): void {
    this.duplicadosCargando.set(true);

    this.clientesService.duplicados().subscribe({
      next: (res) => {
        this.duplicadosCargando.set(false);
        if (res.success && res.data) {
          this.duplicados.set(res.data);
        }
      },
      error: (err) => {
        this.duplicadosCargando.set(false);
        this.toast.error(err.message ?? 'No se pudieron cargar los duplicados.');
      },
    });
  }

  onUnido(): void {
    this.cargarDuplicados();
    this.cargar();
  }

  exportar(): void {
    const f = this.filtros();

    this.clientesService
      .exportar({ busqueda: f.busqueda || undefined, filtro: f.filtro || undefined })
      .subscribe({
        next: (blob) => this.descargarBlob(blob, 'everly_clientes.csv'),
        error: (err) => this.toast.error(err.message ?? 'No se pudo exportar el listado.'),
      });
  }

  private descargarBlob(blob: Blob, nombre: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  etiquetaEstado(estado: string): string {
    return esEstadoPedido(estado) ? ETIQUETA_ESTADO_PEDIDO[estado] : estado;
  }

  tonoEstado(estado: string): string {
    return esEstadoPedido(estado) ? TONO_ESTADO_PEDIDO[estado] : 'neutral';
  }

  etiquetaVenta(estado: string): string {
    return ETIQUETA_ESTADO_VENTA[estado as keyof typeof ETIQUETA_ESTADO_VENTA] ?? estado;
  }

  tonoVenta(estado: string): string {
    return TONO_ESTADO_VENTA[estado as keyof typeof TONO_ESTADO_VENTA] ?? 'neutral';
  }

  etiquetaReserva(estado: string): string {
    return ETIQUETA_ESTADO_RESERVA[estado as keyof typeof ETIQUETA_ESTADO_RESERVA] ?? estado;
  }

  tonoReserva(estado: string): string {
    return TONO_ESTADO_RESERVA[estado as keyof typeof TONO_ESTADO_RESERVA] ?? 'neutral';
  }

  etiquetaDevolucion(estado: string): string {
    return ETIQUETA_ESTADO_DEVOLUCION[estado as keyof typeof ETIQUETA_ESTADO_DEVOLUCION] ?? estado;
  }

  tonoDevolucion(estado: string): string {
    return TONO_ESTADO_DEVOLUCION[estado as keyof typeof TONO_ESTADO_DEVOLUCION] ?? 'neutral';
  }

  whatsapp(cliente: Cliente, mensaje?: string): string {
    return enlaceWhatsApp(cliente.telefono, mensaje);
  }

  readonly moneda = formatearMoneda;

  readonly formatearFecha = formatearFechaCompartida;
}
