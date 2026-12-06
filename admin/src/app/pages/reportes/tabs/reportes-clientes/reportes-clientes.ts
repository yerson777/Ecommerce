import { effect, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, filter } from 'rxjs';
import { formatearMoneda } from '../../../../core/utils/formato';
import { ClientesReporte, ReporteFiltros } from '../../../../core/models/reporte';
import { ReportesService } from '../../../../core/services/reportes.service';
import { CambioEvento, CambiosService } from '../../../../core/services/cambios.service';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { SpinnerComponent } from '../../../../shared/components/spinner/spinner';
import { StatCardComponent } from '../../../../shared/components/stat-card/stat-card';

@Component({
  imports: [StatCardComponent, EmptyStateComponent, SpinnerComponent],
  selector: 'app-reportes-clientes',
  standalone: true,
  styleUrl: './reportes-clientes.scss',
  templateUrl: './reportes-clientes.html',
})
export class ReportesClientesComponent {
  private readonly reportesService = inject(ReportesService);
  private readonly cambios = inject(CambiosService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filtros = input<ReporteFiltros>({});

  readonly datos = signal<ClientesReporte | null>(null);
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
            (cambio) => cambio.tipo.startsWith('cliente_') || cambio.tipo.startsWith('pedido_'),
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

    this.reportesService.clientes(f).subscribe({
      next: (res) => {
        this.cargando.set(false);
        if (res.success && res.data) {
          this.datos.set(res.data);
        }
      },
      error: (err) => {
        this.cargando.set(false);
        this.error = err.message ?? 'No se pudieron cargar los clientes.';
      },
    });
  }

  readonly moneda = formatearMoneda;
}