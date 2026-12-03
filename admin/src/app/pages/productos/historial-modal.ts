import { ChangeDetectorRef, Component, computed, effect, inject, input, OnInit, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ETIQUETA_ESTADO, Producto, ProductoHistorialEntry } from '../../core/models/producto';
import { ProductosService } from '../../core/services/productos.service';
import { BadgeComponent } from '../../shared/components/badge/badge';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state';
import { IconComponent } from '../../shared/components/icon/icon';
import { ModalComponent } from '../../shared/components/modal/modal';
import { PaginatorComponent } from '../../shared/components/paginator/paginator';
import { SpinnerComponent } from '../../shared/components/spinner/spinner';

@Component({
  imports: [CommonModule, ModalComponent, BadgeComponent, EmptyStateComponent, IconComponent, SpinnerComponent, PaginatorComponent],
  selector: 'app-historial-modal',
  standalone: true,
  styleUrl: './historial-modal.scss',
  templateUrl: './historial-modal.html',
})
export class HistorialModalComponent implements OnInit {
  readonly producto = input.required<Producto>();

  readonly cerrado = output<void>();

  private readonly productosService = inject(ProductosService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly registros = signal<ProductoHistorialEntry[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);

  readonly paginaHistorial = signal(1);
  readonly perPageHistorial = signal(5);

  readonly totalHistorial = computed(() => this.registros().length);
  readonly lastPageHistorial = computed(() => Math.ceil(this.totalHistorial() / this.perPageHistorial()));
  readonly historialPaginado = computed(() => {
    const lista = this.registros();
    const inicio = (this.paginaHistorial() - 1) * this.perPageHistorial();
    return lista.slice(inicio, inicio + this.perPageHistorial());
  });

  constructor() {
    effect(() => {
      const lastPage = this.lastPageHistorial();
      if (this.paginaHistorial() > lastPage && lastPage >= 1) {
        this.paginaHistorial.set(lastPage);
      }
    });
  }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.paginaHistorial.set(1);

    this.productosService.historial(this.producto().id).subscribe({
      next: (res) => {
        this.cargando.set(false);
        if (res.success && res.data) {
          this.registros.set(res.data);
        } else {
          this.registros.set([]);
          this.error.set(res.message ?? 'No se pudo cargar el historial.');
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.cargando.set(false);
        this.registros.set([]);
        this.error.set(err.message ?? 'No se pudo cargar el historial.');
        this.cdr.markForCheck();
      },
    });
  }

  etiquetaEstado(estado: string | null): string {
    if (!estado) {
      return '—';
    }
    return ETIQUETA_ESTADO[estado as keyof typeof ETIQUETA_ESTADO] ?? estado;
  }

  tonoEvento(evento: string): string {
    switch (evento) {
      case 'vendida':
        return 'danger';
      case 'reservada':
        return 'warning';
      case 'publicado':
        return 'success';
      default:
        return 'neutral';
    }
  }

  onPaginaHistorial(nueva: number): void {
    this.paginaHistorial.set(nueva);
  }
}