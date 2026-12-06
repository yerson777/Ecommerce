import { effect, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, filter } from 'rxjs';
import { formatearMoneda } from '../../../../core/utils/formato';
import { ReporteFiltros, ReporteResumen } from '../../../../core/models/reporte';
import { ReportesService } from '../../../../core/services/reportes.service';
import { CambioEvento, CambiosService } from '../../../../core/services/cambios.service';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { IconComponent } from '../../../../shared/components/icon/icon';
import { SpinnerComponent } from '../../../../shared/components/spinner/spinner';

@Component({
  imports: [EmptyStateComponent, IconComponent, SpinnerComponent],
  selector: 'app-reportes-resumen',
  standalone: true,
  styleUrl: './reportes-resumen.scss',
  templateUrl: './reportes-resumen.html',
})
export class ReportesResumenComponent {
  private readonly reportesService = inject(ReportesService);
  private readonly cambios = inject(CambiosService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filtros = input<ReporteFiltros>({});

  readonly datos = signal<ReporteResumen | null>(null);
  readonly cargando = signal(true);
  error: string | null = null;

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
              cambio.tipo.startsWith('pedido_') ||
              cambio.tipo.startsWith('pago_') ||
              cambio.tipo.startsWith('venta_') ||
              cambio.tipo.startsWith('cliente_') ||
              cambio.tipo.startsWith('producto_') ||
              cambio.tipo.startsWith('devolucion_') ||
              cambio.tipo.startsWith('caja_'),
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

    this.cargando.set(true);
    this.error = null;

    this.reportesService.resumen(f).subscribe({
      next: (res) => {
        this.cargando.set(false);
        if (res.success && res.data) {
          this.datos.set(res.data);
        }
      },
      error: (err) => {
        this.cargando.set(false);
        this.error = err.message ?? 'No se pudo cargar el resumen.';
      },
    });
  }

  readonly moneda = formatearMoneda;
}