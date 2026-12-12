import { effect, Component, DestroyRef, inject, input, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, filter } from 'rxjs';
import { formatearMoneda } from '../../../../core/utils/formato';
import { ClientesReporte, ReporteFiltros } from '../../../../core/models/reporte';
import { ReportesService } from '../../../../core/services/reportes.service';
import { CambioEvento, CambiosService } from '../../../../core/services/cambios.service';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state';
import { SpinnerComponent } from '../../../../shared/components/spinner/spinner';
import { StatCardComponent } from '../../../../shared/components/stat-card/stat-card';
import { ModalComponent } from '../../../../shared/components/modal/modal';
import { PaginatorComponent } from '../../../../shared/components/paginator/paginator';

@Component({
  imports: [StatCardComponent, EmptyStateComponent, SpinnerComponent, ModalComponent, PaginatorComponent],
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
  readonly modalClientes = signal(false);
  readonly paginaClientes = signal(1);
  readonly porPaginaClientes = 10;
  error: string | null = null;

  readonly clientesTotal = computed(() => this.datos()?.topClientes.length ?? 0);
  readonly clientesTop = computed(() => (this.datos()?.topClientes ?? []).slice(0, 10));
  readonly paginasClientes = computed(() =>
    Math.max(1, Math.ceil(this.clientesTotal() / this.porPaginaClientes)),
  );
  readonly clientesPagina = computed(() => {
    const inicio = (this.paginaClientes() - 1) * this.porPaginaClientes;
    return (this.datos()?.topClientes ?? []).slice(inicio, inicio + this.porPaginaClientes);
  });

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

  abrirClientes(): void {
    this.paginaClientes.set(1);
    this.modalClientes.set(true);
  }

  cerrarClientes(): void {
    this.modalClientes.set(false);
  }

  irPaginaClientes(pagina: number): void {
    this.paginaClientes.set(pagina);
  }

  readonly moneda = formatearMoneda;
}