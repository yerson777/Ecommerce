import { effect, Component, DestroyRef, inject, input, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, filter, finalize } from 'rxjs';
import { formatearFecha as formatearFechaCompartida, formatearMoneda } from '../../../../core/utils/formato';
import {
  ComparacionPeriodo,
  GananciaPorOrigen,
  ProductoMasVendido,
  ReporteFiltros,
  TiempoPromedioVenta,
  VentasPorCategoria,
  VentasPorMarca,
  VentasPorPeriodoResultado,
  VentasPorTalla,
} from '../../../../core/models/reporte';
import { ReportesService } from '../../../../core/services/reportes.service';
import { CambioEvento, CambiosService } from '../../../../core/services/cambios.service';
import { ToastService } from '../../../../core/services/toast.service';
import { imprimirReporteA4 } from '../../../../core/utils/impresion';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { IconComponent } from '../../../../shared/components/icon/icon';
import { BadgeComponent } from '../../../../shared/components/badge/badge';
import { ChartBarsComponent } from '../../../../shared/components/chart-bars/chart-bars';
import { ChartDonutComponent } from '../../../../shared/components/chart-donut/chart-donut';
import { ChartDato } from '../../../../shared/components/chart.models';
import { SpinnerComponent } from '../../../../shared/components/spinner/spinner';
import { ModalComponent } from '../../../../shared/components/modal/modal';
import { PaginatorComponent } from '../../../../shared/components/paginator/paginator';

@Component({
  imports: [BadgeComponent, ChartBarsComponent, ChartDonutComponent, EmptyStateComponent, IconComponent, SpinnerComponent, ModalComponent, PaginatorComponent],
  selector: 'app-reportes-ventas',
  standalone: true,
  styleUrl: './reportes-ventas.scss',
  templateUrl: './reportes-ventas.html',
})
export class ReportesVentasComponent {
  private readonly reportesService = inject(ReportesService);
  private readonly toast = inject(ToastService);
  private readonly cambios = inject(CambiosService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filtros = input<ReporteFiltros>({});

  readonly ventasPeriodo = signal<VentasPorPeriodoResultado | null>(null);
  readonly masVendidos = signal<ProductoMasVendido[]>([]);
  readonly porCategoria = signal<VentasPorCategoria[]>([]);
  readonly porTalla = signal<VentasPorTalla[]>([]);
  readonly porMarca = signal<VentasPorMarca[]>([]);
  readonly tiempoVenta = signal<TiempoPromedioVenta | null>(null);
  readonly comparacion = signal<ComparacionPeriodo | null>(null);
  readonly gananciaOrigen = signal<GananciaPorOrigen | null>(null);
  readonly cargando = signal(true);
  readonly modalMasVendidos = signal(false);
  readonly paginaMasVendidos = signal(1);
  readonly porPaginaMasVendidos = 10;
  readonly formatearFecha = formatearFechaCompartida;

  readonly masVendidosTop = computed(() => this.masVendidos().slice(0, 10));
  readonly paginasMasVendidos = computed(() =>
    Math.max(1, Math.ceil(this.masVendidos().length / this.porPaginaMasVendidos)),
  );
  readonly masVendidosPagina = computed(() => {
    const inicio = (this.paginaMasVendidos() - 1) * this.porPaginaMasVendidos;
    return this.masVendidos().slice(inicio, inicio + this.porPaginaMasVendidos);
  });
  error: string | null = null;
  private cargaId = 0;

  constructor() {
    effect(() => {
      void this.filtros();
      this.cargar();
    });
    this.escucharCambios();
  }

  private escucharCambios(): void {
    this.cambios.cambios$
      .pipe(
        filter((cambios: CambioEvento[]) =>
          cambios.some(
            (cambio) =>
              cambio.tipo.startsWith('venta_') ||
              cambio.tipo.startsWith('producto_') ||
              cambio.tipo.startsWith('categoria_') ||
              cambio.tipo.startsWith('talla_') ||
              cambio.tipo.startsWith('marca_') ||
              cambio.tipo.startsWith('proveedor_'),
          ),
        ),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (!this.cargando()) {
          this.cargar();
        }
      });
  }

  cargar(): void {
    const f = this.filtros();
    const cargaId = ++this.cargaId;
    let pendientes = 8;

    const finalizar = (): void => {
      if (cargaId !== this.cargaId) {
        return;
      }
      pendientes -= 1;
      if (pendientes === 0) {
        this.cargando.set(false);
      }
    };

    const fallo = (err: { message?: string }, mensaje: string): void => {
      if (cargaId !== this.cargaId) {
        return;
      }
      this.error = err.message ?? mensaje;
      this.toast.error(err.message ?? mensaje);
    };

    this.cargando.set(true);
    this.error = null;

    this.reportesService.ventasPorPeriodo(f).pipe(finalize(finalizar)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.ventasPeriodo.set(res.data);
        }
      },
      error: (err) => fallo(err, 'No se pudieron cargar las ventas por período.'),
    });

    this.reportesService.productosMasVendidos({ ...f, limite: 100 }).pipe(finalize(finalizar)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.masVendidos.set(res.data);
        }
      },
      error: (err) => fallo(err, 'No se pudieron cargar los productos más vendidos.'),
    });

    this.reportesService.ventasPorCategoria(f).pipe(finalize(finalizar)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.porCategoria.set(res.data);
        }
      },
      error: (err) => fallo(err, 'No se pudieron cargar las ventas por categoría.'),
    });

    this.reportesService.ventasPorTalla(f).pipe(finalize(finalizar)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.porTalla.set(res.data);
        }
      },
      error: (err) => fallo(err, 'No se pudieron cargar las ventas por talla.'),
    });

    this.reportesService.ventasPorMarca(f).pipe(finalize(finalizar)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.porMarca.set(res.data);
        }
      },
      error: (err) => fallo(err, 'No se pudieron cargar las ventas por marca.'),
    });

    this.reportesService.tiempoPromedioVenta(f).pipe(finalize(finalizar)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.tiempoVenta.set(res.data);
        }
      },
      error: (err) => fallo(err, 'No se pudo cargar el tiempo promedio de venta.'),
    });

    this.reportesService.comparacion(f).pipe(finalize(finalizar)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.comparacion.set(res.data);
        }
      },
      error: (err) => fallo(err, 'No se pudo cargar la comparación con el período anterior.'),
    });

    this.reportesService.gananciaPorOrigen(f).pipe(finalize(finalizar)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.gananciaOrigen.set(res.data);
        }
      },
      error: (err) => fallo(err, 'No se pudo cargar la ganancia por origen.'),
    });
  }

  chartVentas(): ChartDato[] {
    const datos = this.ventasPeriodo()?.datos ?? [];
    return datos.map((d) => ({
      etiqueta: d.periodo,
      valor: parseFloat(d.monto_total),
    }));
  }

  chartCategorias(): ChartDato[] {
    return this.porCategoria().map((c) => ({
      etiqueta: c.categoria,
      valor: parseFloat(c.monto_total),
      color: this.colorPorIndice(this.porCategoria().indexOf(c)),
    }));
  }

  chartTallas(): ChartDato[] {
    return this.porTalla().map((t) => ({
      etiqueta: t.talla,
      valor: parseFloat(t.monto_total),
      color: this.colorPorIndice(this.porTalla().indexOf(t)),
    }));
  }

  chartMarcas(): ChartDato[] {
    return this.porMarca().map((m) => ({
      etiqueta: m.marca,
      valor: parseFloat(m.monto_total),
      color: this.colorPorIndice(this.porMarca().indexOf(m)),
    }));
  }

  colorPorIndice(indice: number): string {
    const paleta = ['#a13a75', '#c9a227', '#2f6f9f', '#1f8a58', '#b26a00', '#7a5fa0', '#c0392b', '#8a5a44'];
    return paleta[indice % paleta.length];
  }

  chartOrigen(): ChartDato[] {
    const filas = this.gananciaOrigen()?.por_origen ?? [];
    return filas
      .filter((f) => f.origen === 'fardo_coreano' || f.origen === 'fardo_americano')
      .map((f) => ({
        etiqueta: f.etiqueta,
        valor: parseFloat(f.ganancia),
        color: f.origen === 'fardo_coreano' ? '#2f6f9f' : '#a13a75',
      }));
  }

  ganadorTexto(): string {
    const ganador = this.gananciaOrigen()?.comparacion?.ganador;
    if (ganador === 'fardo_coreano') {
      return 'Fardo coreano';
    }
    if (ganador === 'fardo_americano') {
      return 'Fardo americano';
    }
    return 'Empate';
  }

  ganadorTone(): 'success' | 'info' {
    const ganador = this.gananciaOrigen()?.comparacion?.ganador;
    return ganador === 'empate' ? 'info' : 'success';
  }

  diferenciaPctTexto(): string {
    const pct = this.gananciaOrigen()?.comparacion?.diferencia_pct;
    if (pct === null || pct === undefined) {
      return '—';
    }
    const numero = parseFloat(pct);
    const signo = numero > 0 ? '+' : '';
    return `${signo}${numero.toFixed(1)}%`;
  }

  readonly moneda = formatearMoneda;

  dias(valor: number | null | undefined): string {
    if (valor === null || valor === undefined) {
      return '—';
    }
    return valor === 1 ? '1 día' : `${valor} días`;
  }

  variacion(valor: number | null | undefined): string {
    if (valor === null || valor === undefined) {
      return '—';
    }
    const signo = valor > 0 ? '+' : '';
    return `${signo}${valor.toFixed(1)}%`;
  }

  variacionTone(valor: number | null | undefined): 'success' | 'danger' | 'info' {
    if (valor === null || valor === undefined || valor === 0) {
      return 'info';
    }
    return valor > 0 ? 'success' : 'danger';
  }

  abrirMasVendidos(): void {
    this.paginaMasVendidos.set(1);
    this.modalMasVendidos.set(true);
  }

  cerrarMasVendidos(): void {
    this.modalMasVendidos.set(false);
  }

  irPaginaMasVendidos(pagina: number): void {
    this.paginaMasVendidos.set(pagina);
  }

  exportar(): void {
    const f = this.filtros();

    this.reportesService
      .exportar('ventas', {
        periodo: f.periodo,
        fecha_desde: f.fecha_desde,
        fecha_hasta: f.fecha_hasta,
      })
      .subscribe({
        next: (blob) => this.descargarBlob(blob, 'reporte_ventas.csv'),
        error: (err) => this.toast.error(err.message ?? 'No se pudo exportar el reporte de ventas.'),
      });
  }

  imprimir(): void {
    imprimirReporteA4('Everly');
  }

  rangoTexto(): string {
    const actual = this.comparacion()?.rango_actual;
    return actual ? `${actual.desde} a ${actual.hasta}` : 'Todo el histórico';
  }

  hoyTexto(): string {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()}`;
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

  etiquetaAgrupacion(): string {
    const agrupacion = this.ventasPeriodo()?.agrupacion ?? 'mes';
    if (agrupacion === 'dia') {
      return 'día';
    }
    if (agrupacion === 'semana') {
      return 'semana';
    }
    return 'mes';
  }
}