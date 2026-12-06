import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { formatearFecha as formatearFechaCompartida, formatearMoneda } from '../../core/utils/formato';
import { FormsModule } from '@angular/forms';
import {
  FuenteMovimiento,
  FlujoCaja,
  Gasto,
  Movimiento,
  ObjetivoEliminar,
  PeriodoFlujo,
  SaldoCaja,
  TipoMovimiento,
} from '../../core/models/caja';
import { Paginated } from '../../core/models/paginated';
import { CategoriaGastoRef } from '../../core/models/caja';
import { MetodoPagoRef } from '../../core/models/pago';
import { CambioEvento, CambiosService } from '../../core/services/cambios.service';
import { CajaService } from '../../core/services/caja.service';
import { PagosService } from '../../core/services/pagos.service';
import { ToastService } from '../../core/services/toast.service';
import { ApiError } from '../../core/models/api-response';
import { BadgeComponent } from '../../shared/components/badge/badge';
import { ChartBarsComponent } from '../../shared/components/chart-bars/chart-bars';
import { ChartDato } from '../../shared/components/chart.models';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state';
import { NotificationCenterComponent } from '../../shared/components/notification-center/notification-center';
import { PaginatorComponent } from '../../shared/components/paginator/paginator';
import { SpinnerComponent } from '../../shared/components/spinner/spinner';
import { StatCardComponent } from '../../shared/components/stat-card/stat-card';
import { IngresoManualModalComponent } from './ingreso-manual-modal';
import { RegistroGastoModalComponent } from './registro-gasto-modal';
import { debounceTime, distinctUntilChanged, switchMap, catchError, of, map, Subject, Subscription, filter } from 'rxjs';

@Component({
  imports: [
    FormsModule,
    BadgeComponent,
    ChartBarsComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    NotificationCenterComponent,
    PaginatorComponent,
    SpinnerComponent,
    StatCardComponent,
    RegistroGastoModalComponent,
    IngresoManualModalComponent,
  ],
  selector: 'app-caja',
  standalone: true,
  styleUrl: './caja.scss',
  templateUrl: './caja.html',
})
export class CajaComponent implements OnInit {
  private readonly cajaService = inject(CajaService);
  private readonly pagosService = inject(PagosService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cambios = inject(CambiosService);

  readonly saldo = signal<SaldoCaja | null>(null);
  readonly saldoPeriodo = signal<SaldoCaja | null>(null);
  readonly flujo = signal<FlujoCaja | null>(null);
  readonly cargandoFlujo = signal(false);
  readonly periodoFlujo = signal<PeriodoFlujo>('ultimos_30_dias');
  readonly filtros = signal({
    busqueda: '',
    tipo: '' as '' | TipoMovimiento,
    fecha_desde: '',
    fecha_hasta: '',
  });
  readonly resumenMetodo = signal<any[]>([]);
  readonly cierre = signal<any | null>(null);
  fechaCierre = '';
  readonly metodos = signal<MetodoPagoRef[]>([]);
  readonly categorias = signal<CategoriaGastoRef[]>([]);
  readonly resultados = signal<Paginated<Movimiento> | null>(null);
  readonly cargando = signal(true);
  readonly pagina = signal(1);
  readonly perPage = 10;

  registrandoGasto = false;
  registrandoIngreso = false;
  objetivoEliminar: ObjetivoEliminar | null = null;
  eliminando = false;

  private readonly buscar$ = new Subject<string>();
  private buscarSubscription: Subscription | null = null;

  ngOnInit(): void {
    this.cargarCatalogo();
    this.fechaCierre = new Date().toISOString().slice(0, 10);
    this.cargarTodo();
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
        filter((cambios: CambioEvento[]) =>
          cambios.some(
            (cambio) =>
              cambio.tipo.startsWith('pago_') ||
              cambio.tipo.startsWith('venta_') ||
              cambio.tipo.startsWith('caja_') ||
              cambio.tipo.startsWith('compra_') ||
              cambio.tipo.startsWith('devolucion_'),
          ),
        ),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (!this.cargando()) {
          this.cargarTodo();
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
    const f = this.filtros();
    return this.cajaService.listar({
      busqueda: texto || undefined,
      tipo: f.tipo || null,
      fecha_desde: f.fecha_desde || null,
      fecha_hasta: f.fecha_hasta || null,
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
        this.toast.error(err.message ?? 'No se pudieron cargar los movimientos.');
        return of(null);
      })
    );
  }

  cambiarPeriodoFlujo(): void {
    this.cargarFlujo();
    this.cargarResumenMetodo();
  }

  onBuscar(): void {
    this.pagina.set(1);
    this.cargar();
    this.cargarSaldoPeriodo();
  }

  onPagina(nueva: number): void {
    this.pagina.set(nueva);
    this.cargar();
  }

  limpiarFiltros(): void {
    this.filtros.set({ busqueda: '', tipo: '', fecha_desde: '', fecha_hasta: '' });
    this.onBuscar();
  }

  abrirGasto(): void {
    this.registrandoGasto = true;
  }

  cerrarGasto(): void {
    this.registrandoGasto = false;
  }

  onGastoRegistrado(_gasto: Gasto): void {
    this.registrandoGasto = false;
    this.cargarTodo();
  }

  abrirIngreso(): void {
    this.registrandoIngreso = true;
  }

  cerrarIngreso(): void {
    this.registrandoIngreso = false;
  }

  onIngresoRegistrado(_movimiento: Movimiento): void {
    this.registrandoIngreso = false;
    this.cargarTodo();
  }

  pedirEliminar(movimiento: Movimiento): void {
    this.objetivoEliminar = {
      id: movimiento.fuente === 'gasto' ? (movimiento.gasto_id ?? movimiento.id) : movimiento.id,
      origen: movimiento.fuente === 'gasto' ? 'gasto' : 'movimiento',
      descripcion: movimiento.descripcion,
      monto: movimiento.monto,
    };
  }

  cancelarEliminar(): void {
    this.objetivoEliminar = null;
  }

  eliminar(): void {
    const objetivo = this.objetivoEliminar;
    if (!objetivo || this.eliminando) {
      return;
    }

    this.eliminando = true;
    const operacion =
      objetivo.origen === 'gasto'
        ? this.cajaService.eliminarGasto(objetivo.id)
        : this.cajaService.eliminarMovimiento(objetivo.id);

    operacion.subscribe({
      next: () => {
        this.eliminando = false;
        this.objetivoEliminar = null;
        this.toast.success(objetivo.origen === 'gasto' ? 'Gasto eliminado.' : 'Movimiento eliminado.');
        this.cargarTodo();
      },
      error: (err: ApiError) => {
        this.eliminando = false;
        this.toast.error(err.message ?? 'No se pudo eliminar.');
      },
    });
  }

  puedeEliminar(movimiento: Movimiento): boolean {
    return movimiento.fuente !== 'pago';
  }

  private cargarCatalogo(): void {
    this.pagosService.metodosPago().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.metodos.set(res.data);
        }
      },
      error: () => undefined,
    });

    this.cajaService.categoriasGasto().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.categorias.set(res.data);
        }
      },
      error: () => undefined,
    });
  }

  private cargarTodo(): void {
    this.cargarSaldo();
    this.cargarSaldoPeriodo();
    this.cargarFlujo();
    this.cargar();
    this.cargarResumenMetodo();
    this.cargarCierre();
  }

  private cargarFlujo(): void {
    this.cargandoFlujo.set(true);

    this.cajaService.flujo(this.periodoFlujo()).subscribe({
      next: (res) => {
        this.cargandoFlujo.set(false);
        if (res.success && res.data) {
          this.flujo.set(res.data);
        }
      },
      error: () => {
        this.cargandoFlujo.set(false);
      },
    });
  }

  chartIngresos(): ChartDato[] {
    return (this.flujo()?.dias ?? []).map((d) => ({
      etiqueta: this.etiquetaFechaCorta(d.fecha),
      valor: parseFloat(d.ingresos),
    }));
  }

  chartEgresos(): ChartDato[] {
    return (this.flujo()?.dias ?? []).map((d) => ({
      etiqueta: this.etiquetaFechaCorta(d.fecha),
      valor: parseFloat(d.egresos),
    }));
  }

  saldoFinPeriodo(): string | null {
    const dias = this.flujo()?.dias ?? [];
    return dias.length > 0 ? dias[dias.length - 1].saldo : null;
  }

  private cargarSaldo(): void {
    this.cajaService.saldo().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.saldo.set(res.data);
        }
      },
      error: () => undefined,
    });
  }

  private cargarSaldoPeriodo(): void {
    const f = this.filtros();
    if (f.fecha_desde || f.fecha_hasta) {
      this.cajaService
        .saldo({ fecha_desde: f.fecha_desde || null, fecha_hasta: f.fecha_hasta || null })
        .subscribe({
          next: (res) => {
            if (res.success && res.data) {
              this.saldoPeriodo.set(res.data);
            }
          },
          error: () => undefined,
        });
    } else {
      this.saldoPeriodo.set(null);
    }
  }

  cargarResumenMetodo(): void {
    this.cajaService.resumenPorMetodo(this.periodoFlujo()).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.resumenMetodo.set(res.data);
        }
      },
      error: () => undefined,
    });
  }

  cargarCierre(): void {
    this.cajaService.cierreDiario(this.fechaCierre).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.cierre.set(res.data);
        }
      },
      error: () => undefined,
    });
  }

  exportarExcel(): void {
    this.cajaService.exportarExcel({
      ...this.filtros(),
      tipo: this.filtros().tipo || null,
    }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `caja-${new Date().toISOString().slice(0, 10)}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err: unknown) => {
        let mensaje = 'No se pudo exportar a Excel.';
        if (err instanceof HttpErrorResponse && err.message) {
          mensaje = err.message;
        }
        this.toast.error(mensaje);
      },
    });
  }

  private cargar(): void {
    const f = this.filtros();

    this.cargando.set(true);

    this.cajaService
      .listar({
        busqueda: f.busqueda || undefined,
        tipo: f.tipo || null,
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
          this.toast.error(err.message ?? 'No se pudieron cargar los movimientos.');
        },
      });
  }

  etiquetaTipo(tipo: TipoMovimiento): string {
    return tipo === 'ingreso' ? 'Ingreso' : 'Egreso';
  }

  tonoTipo(tipo: TipoMovimiento): string {
    return tipo === 'ingreso' ? 'success' : 'danger';
  }

  etiquetaFuente(fuente: FuenteMovimiento): string {
    return fuente === 'pago' ? 'Pago' : fuente === 'gasto' ? 'Gasto' : 'Manual';
  }

  readonly moneda = formatearMoneda;

  readonly formatearFecha = formatearFechaCompartida;

  etiquetaFechaCorta(fecha: string): string {
    return fecha.slice(8, 10) + '/' + fecha.slice(5, 7);
  }
}