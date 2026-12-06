import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { formatearMoneda } from '../../core/utils/formato';
import { FormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged, switchMap, catchError, of, map, Subject, Subscription, filter } from 'rxjs';
import {
  CategoriaRef,
  CondicionRef,
  ETIQUETA_ESTADO,
  ETIQUETA_ORDEN,
  EstadoPrenda,
  MarcaRef,
  OrdenProducto,
  Producto,
  TallaRef,
  TONO_ESTADO,
} from '../../core/models/producto';
import { ApiError } from '../../core/models/api-response';
import { Paginated } from '../../core/models/paginated';
import { CambioEvento, CambiosService } from '../../core/services/cambios.service';
import { CatalogosService } from '../../core/services/catalogos.service';
import { InventarioService } from '../../core/services/inventario.service';
import { ProductosService } from '../../core/services/productos.service';
import { ToastService } from '../../core/services/toast.service';
import { BadgeComponent } from '../../shared/components/badge/badge';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state';
import { NotificationCenterComponent } from '../../shared/components/notification-center/notification-center';
import { PaginatorComponent } from '../../shared/components/paginator/paginator';
import { SpinnerComponent } from '../../shared/components/spinner/spinner';
import { EstadoModalComponent } from './estado-modal';
import { HistorialModalComponent } from './historial-modal';
import { ImagenesModalComponent } from './imagenes-modal';
import { ProductoFormModalComponent } from './producto-form-modal';

interface ModalFormulario {
  abierto: boolean;
  producto: Producto | null;
  readonly: boolean;
}

interface ModalEstado {
  abierto: boolean;
  producto: Producto | null;
  tipo: 'reservar' | 'vender';
}

@Component({
  imports: [
    FormsModule,
    BadgeComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    PaginatorComponent,
    SpinnerComponent,
    ProductoFormModalComponent,
    EstadoModalComponent,
    HistorialModalComponent,
    ImagenesModalComponent,
    NotificationCenterComponent,
  ],
  selector: 'app-productos',
  standalone: true,
  styleUrl: './productos.scss',
  templateUrl: './productos.html',
})
export class ProductosComponent implements OnInit {
  private readonly productosService = inject(ProductosService);
  private readonly catalogosService = inject(CatalogosService);
  private readonly inventarioService = inject(InventarioService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cambios = inject(CambiosService);

  readonly filtros = signal({
    busqueda: '',
    categoria: null as number | null,
    talla: null as number | null,
    marca: null as number | null,
    condicion: null as number | null,
    estado: '' as '' | EstadoPrenda,
    publicado: '' as '' | '1' | '0',
    precio_min: null as number | null,
    precio_max: null as number | null,
    orden: 'recientes' as OrdenProducto,
  });

  readonly pagina = signal(1);
  readonly perPage = signal(10);
  readonly resultados = signal<Paginated<Producto> | null>(null);
  readonly cargando = signal(true);

  readonly categorias = signal<CategoriaRef[]>([]);
  readonly tallas = signal<TallaRef[]>([]);
  readonly marcas = signal<MarcaRef[]>([]);
  readonly condiciones = signal<CondicionRef[]>([]);

  readonly modalFormulario = signal<ModalFormulario>({ abierto: false, producto: null, readonly: false });
  readonly modalImagenes = signal<Producto | null>(null);
  readonly modalEstado = signal<ModalEstado>({ abierto: false, producto: null, tipo: 'reservar' });
  readonly modalHistorial = signal<Producto | null>(null);

  eliminarObjetivo: Producto | null = null;
  liberarObjetivo: Producto | null = null;
  ocultarObjetivo: Producto | null = null;

  private readonly buscar$ = new Subject<string>();
  private buscarSubscription: Subscription | null = null;

  ngOnInit(): void {
    this.cargarCatalogos();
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
        filter((cambios: CambioEvento[]) =>
          cambios.some((cambio) =>
            cambio.tipo.startsWith('producto_') ||
            cambio.tipo.startsWith('categoria_') ||
            cambio.tipo.startsWith('talla_') ||
            cambio.tipo.startsWith('marca_') ||
            cambio.tipo.startsWith('condicion_'),
          ),
        ),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((cambios) => {
        const tipos = cambios.map((cambio) => cambio.tipo);

        if (tipos.some((tipo) =>
          tipo.startsWith('categoria_') ||
          tipo.startsWith('talla_') ||
          tipo.startsWith('marca_') ||
          tipo.startsWith('condicion_'),
        )) {
          this.cargarCatalogos();
        }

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
    return this.productosService.listar({
      busqueda: texto || undefined,
      categoria: this.filtros().categoria,
      talla: this.filtros().talla,
      marca: this.filtros().marca,
      condicion: this.filtros().condicion,
      estado: this.filtros().estado || null,
      publicado: this.filtros().publicado === '' ? null : this.filtros().publicado === '1',
      precio_min: this.filtros().precio_min,
      precio_max: this.filtros().precio_max,
      orden: this.filtros().orden,
      page: this.pagina(),
      per_page: this.perPage(),
    }).pipe(
      map(res => {
        this.cargando.set(false);
        if (res.success && res.data) {
          this.resultados.set(res.data);
        }
      }),
      catchError(err => {
        this.cargando.set(false);
        this.toast.error(err.message ?? 'No se pudieron cargar los productos.');
        return of(null);
      })
    );
  }

  onBuscar(): void {
    this.pagina.set(1);
    this.cargar();
  }

  limpiarFiltros(): void {
    this.filtros.set({
      busqueda: '',
      categoria: null,
      talla: null,
      marca: null,
      condicion: null,
      estado: '',
      publicado: '',
      precio_min: null,
      precio_max: null,
      orden: 'recientes',
    });
    this.onBuscar();
  }

  onPagina(page: number): void {
    this.pagina.set(page);
    this.cargar();
  }

  onPerPage(perPage: number): void {
    this.perPage.set(perPage);
    this.onBuscar();
  }

  private cargarCatalogos(): void {
    this.catalogosService.categorias().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.categorias.set(res.data);
        }
      },
      error: () => undefined,
    });

    this.catalogosService.tallas().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.tallas.set(res.data);
        }
      },
      error: () => undefined,
    });

    this.catalogosService.marcas().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.marcas.set(res.data);
        }
      },
      error: () => undefined,
    });

    this.catalogosService.condiciones().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.condiciones.set(res.data);
        }
      },
      error: () => undefined,
    });
  }

  cargar(): void {
    const f = this.filtros();

    this.cargando.set(true);

    this.productosService
      .listar({
        busqueda: f.busqueda || undefined,
        categoria: f.categoria,
        talla: f.talla,
        marca: f.marca,
        condicion: f.condicion,
        estado: f.estado || null,
        publicado: f.publicado === '' ? null : f.publicado === '1',
        precio_min: f.precio_min,
        precio_max: f.precio_max,
        orden: f.orden,
        page: this.pagina(),
        per_page: this.perPage(),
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
          this.toast.error(err.message ?? 'No se pudieron cargar los productos.');
        },
      });
  }

  nuevoProducto(): void {
    this.modalFormulario.set({ abierto: true, producto: null, readonly: false });
  }

  abrirEdicion(producto: Producto): void {
    this.modalFormulario.set({ abierto: true, producto, readonly: false });
  }

  abrirLectura(producto: Producto): void {
    this.modalFormulario.set({ abierto: true, producto, readonly: true });
  }

  cerrarFormulario(): void {
    this.modalFormulario.set({ abierto: false, producto: null, readonly: false });
  }

  abrirImagenes(producto: Producto): void {
    this.modalImagenes.set(producto);
  }

  cerrarImagenes(): void {
    this.modalImagenes.set(null);
  }

  abrirEstado(producto: Producto, tipo: 'reservar' | 'vender'): void {
    this.modalEstado.set({ abierto: true, producto, tipo });
  }

  cerrarEstado(): void {
    this.modalEstado.set({ abierto: false, producto: null, tipo: 'reservar' });
  }

  abrirHistorial(producto: Producto): void {
    this.modalHistorial.set(producto);
  }

  cerrarHistorial(): void {
    this.modalHistorial.set(null);
  }

  cambiarPublicado(producto: Producto): void {
    if (producto.estado === 'vendida') {
      return;
    }

    if (producto.estado !== 'disponible' && producto.publicado) {
      this.ocultarObjetivo = producto;
      return;
    }

    this.ejecutarCambioPublicado(producto);
  }

  confirmarOcultar(): void {
    const producto = this.ocultarObjetivo;
    this.ocultarObjetivo = null;

    if (producto) {
      this.ejecutarCambioPublicado(producto);
    }
  }

  private ejecutarCambioPublicado(producto: Producto): void {
    this.productosService.actualizar(producto.id, { publicado: !producto.publicado }).subscribe({
      next: (res) => {
        if (res.success) {
          this.toast.success(producto.publicado ? 'Prenda oculta de la tienda.' : 'Prenda publicada.');
          this.cargar();
        }
      },
      error: (err: ApiError) => {
        const detalle = err.errors?.['publicado']?.[0];
        this.toast.error(detalle ?? err.message ?? 'No se pudo cambiar la publicación.');
      },
    });
  }

  duplicar(producto: Producto): void {
    this.productosService.duplicar(producto.id).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.toast.success('Prenda duplicada. Ajustá los datos y guardá.');
          this.cargar();
          this.modalFormulario.set({ abierto: true, producto: res.data, readonly: false });
        }
      },
      error: (err) => {
        this.toast.error(err.message ?? 'No se pudo duplicar la prenda.');
      },
    });
  }

  exportar(): void {
    const f = this.filtros();

    this.productosService
      .exportar({
        busqueda: f.busqueda || undefined,
        categoria: f.categoria,
        talla: f.talla,
        marca: f.marca,
        condicion: f.condicion,
        estado: f.estado || null,
        publicado: f.publicado === '' ? null : f.publicado === '1',
        precio_min: f.precio_min,
        precio_max: f.precio_max,
        orden: f.orden,
      })
      .subscribe({
        next: (blob) => this.descargarBlob(blob, 'everly_productos.csv'),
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

  solicitarEliminar(producto: Producto): void {
    this.eliminarObjetivo = producto;
  }

  confirmarEliminar(): void {
    const producto = this.eliminarObjetivo;
    if (!producto) {
      return;
    }

    this.productosService.eliminar(producto.id).subscribe({
      next: (res) => {
        this.eliminarObjetivo = null;
        if (res.success) {
          this.toast.success('Producto eliminado.');
          this.cargar();
        }
      },
      error: (err) => {
        this.eliminarObjetivo = null;
        this.toast.error(err.message ?? 'No se pudo eliminar el producto.');
      },
    });
  }

  solicitarLiberar(producto: Producto): void {
    this.liberarObjetivo = producto;
  }

  confirmarLiberar(): void {
    const producto = this.liberarObjetivo;
    if (!producto) {
      return;
    }

    this.liberarObjetivo = null;

    this.inventarioService.liberar(producto.id).subscribe({
      next: (res) => {
        if (res.success) {
          this.toast.success('Reserva liberada y prenda disponible nuevamente.');
          this.cargar();
        }
      },
      error: (err) => {
        this.toast.error(err.message ?? 'No se pudo liberar la reserva.');
      },
    });
  }

  readonly opcionesOrden: { valor: OrdenProducto; etiqueta: string }[] = Object.entries(ETIQUETA_ORDEN).map(
    ([valor, etiqueta]) => ({ valor: valor as OrdenProducto, etiqueta }),
  );

  etiquetaEstado(estado: string): string {
    return ETIQUETA_ESTADO[estado as keyof typeof ETIQUETA_ESTADO] ?? estado;
  }

  etiquetaCondicion(condicion: { nombre: string } | null | undefined): string {
    return condicion?.nombre ?? '—';
  }

  tonoEstado(estado: string): string {
    return TONO_ESTADO[estado as keyof typeof TONO_ESTADO] ?? 'neutral';
  }

  readonly moneda = formatearMoneda;
}
