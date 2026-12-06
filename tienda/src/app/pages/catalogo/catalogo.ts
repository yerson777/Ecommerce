import { Component, DestroyRef, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, filter } from 'rxjs';
import { CambioEvento, CambiosService } from '../../core/services/cambios.service';
import { CatalogoService } from '../../core/services/catalogo.service';
import { CartService } from '../../core/services/cart.service';
import { CartToastService } from '../../core/services/cart-toast.service';
import { BannerCarouselService } from '../../core/services/banner-carousel.service';
import { MEDIDAS_BANNER } from '../../core/models/banner';
import { ProductoPublico, CategoriaRef, TallaRef } from '../../core/models/producto';
import { OfertaPublica } from '../../core/models/oferta';
import { formatearPrecio, precioEfectivo, tieneOferta } from '../../core/utils/precio';
import { imagenPrincipal, imagenPrincipalVariante } from '../../core/utils/producto';

@Component({
  imports: [CommonModule],
  providers: [BannerCarouselService],
  selector: 'app-catalogo',
  styleUrl: './catalogo.scss',
  templateUrl: './catalogo.html',
})
export class CatalogoComponent implements OnInit, OnDestroy {
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly productos = signal<ProductoPublico[]>([]);
  readonly categorias = signal<CategoriaRef[]>([]);
  readonly tallas = signal<TallaRef[]>([]);

  readonly carrusel = inject(BannerCarouselService);
  readonly medida = MEDIDAS_BANNER.catalogo;
  private readonly cartToast = inject(CartToastService);
  private readonly cambios = inject(CambiosService);
  private readonly destroyRef = inject(DestroyRef);
  private solicitudCatalogo = 0;

  readonly formatearPrecio = formatearPrecio;
  readonly precioEfectivo = precioEfectivo;
  readonly tieneOferta = tieneOferta;
  readonly imagenPrincipal = imagenPrincipal;
  readonly imagenPrincipalVariante = imagenPrincipalVariante;

  readonly busqueda = signal('');
  readonly categoriaActiva = signal<number | null>(null);
  readonly tallaActiva = signal<number | null>(null);
  readonly ofertaActiva = signal<number | null>(null);
  readonly ofertaEncabezado = signal<OfertaPublica | null>(null);

  readonly pagina = signal(1);
  readonly total = signal(0);
  readonly ultimaPagina = signal(1);
  readonly porPagina = signal(12);

  constructor(
    private readonly catalogo: CatalogoService,
    private readonly carrito: CartService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.leerParametros();
    this.cargarFiltros();
    this.carrusel.cargar({ ubicacion: 'catalogo' });
    this.cargar();
    this.escucharCambios();
  }

  private escucharCambios(): void {
    this.cambios.cambios$
      .pipe(
        filter((cambios: CambioEvento[]) =>
          cambios.some((cambio) => this.esCambioRelevante(cambio)),
        ),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((cambios) => {
        const tipos = cambios.map((cambio) => cambio.tipo);

        if (tipos.some((tipo) => tipo.startsWith('categoria_') || tipo.startsWith('talla_'))) {
          this.cargarFiltros();
        }

        const ofertaId = this.ofertaActiva();
        if (ofertaId && tipos.some((tipo) => tipo.startsWith('oferta_'))) {
          this.catalogo.oferta(ofertaId).subscribe({
            next: (res) => this.ofertaEncabezado.set(res.data ?? null),
          });
        }

        this.cargar(true);
      });
  }

  private esCambioRelevante(cambio: CambioEvento): boolean {
    return cambio.tipo.startsWith('producto_')
      || cambio.tipo.startsWith('categoria_')
      || cambio.tipo.startsWith('talla_')
      || cambio.tipo.startsWith('oferta_');
  }

  /** Lee ?categoria= y ?oferta= (llegan desde los enlaces de los banners). */
  private leerParametros(): void {
    const params = this.route.snapshot.queryParamMap;
    const categoria = Number(params.get('categoria'));
    const oferta = Number(params.get('oferta'));

    if (Number.isFinite(categoria) && categoria > 0) {
      this.categoriaActiva.set(categoria);
    }
    if (Number.isFinite(oferta) && oferta > 0) {
      this.ofertaActiva.set(oferta);
      this.catalogo.oferta(oferta).subscribe({
        next: (res) => this.ofertaEncabezado.set(res.data ?? null),
      });
    }
  }

  ngOnDestroy(): void {
    this.carrusel.destruir();
  }

  enCarrito(id: number): boolean {
    return this.carrito.contiene(id);
  }

  cargarFiltros(): void {
    this.catalogo.categorias().subscribe({
      next: (res) => this.categorias.set(res.data ?? []),
    });
    this.catalogo.tallas().subscribe({
      next: (res) => this.tallas.set(res.data ?? []),
    });
  }

  cargar(silencioso = false): void {
    const solicitud = ++this.solicitudCatalogo;
    if (!silencioso) {
      this.cargando.set(true);
      this.error.set(null);
    }
    this.catalogo
      .listar({
        categoria: this.categoriaActiva(),
        talla: this.tallaActiva(),
        busqueda: this.busqueda(),
        oferta: this.ofertaActiva(),
        page: this.pagina(),
        per_page: this.porPagina(),
      })
      .subscribe({
        next: (res) => {
          if (solicitud !== this.solicitudCatalogo) {
            return;
          }
          const paginado = res.data;
          this.error.set(null);
          if (!paginado) {
            this.productos.set([]);
            this.total.set(0);
            this.ultimaPagina.set(1);
            this.cargando.set(false);
            return;
          }
          this.productos.set(paginado.data);
          this.total.set(paginado.total);
          this.ultimaPagina.set(paginado.last_page);
          this.cargando.set(false);
        },
        error: () => {
          if (solicitud !== this.solicitudCatalogo) {
            return;
          }
          if (!silencioso) {
            this.error.set('No pudimos cargar el catálogo. Verificá tu conexión e intentá de nuevo.');
          }
          this.cargando.set(false);
        },
      });
  }

  cambiarCategoria(id: number | null): void {
    this.categoriaActiva.set(id);
    this.pagina.set(1);
    this.cargar();
  }

  cambiarTalla(id: number | null): void {
    this.tallaActiva.set(id);
    this.pagina.set(1);
    this.cargar();
  }

  buscar(): void {
    this.pagina.set(1);
    this.cargar();
  }

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.categoriaActiva.set(null);
    this.tallaActiva.set(null);
    this.ofertaActiva.set(null);
    this.ofertaEncabezado.set(null);
    this.pagina.set(1);
    this.cargar();
  }

  cambiarPagina(siguiente: number): void {
    if (siguiente < 1 || siguiente > this.ultimaPagina()) {
      return;
    }
    this.pagina.set(siguiente);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.cargar();
  }

  verDetalle(id: number): void {
    this.router.navigate(['/producto', id]);
  }

  trackByProducto(_indice: number, producto: ProductoPublico): number {
    return producto.id;
  }

  agregarAlCarrito(producto: ProductoPublico): void {
    const imagen = this.imagenPrincipalVariante(producto, 'thumb');
    const agregado = this.carrito.agregar({
      producto_id: producto.id,
      codigo: producto.codigo,
      nombre: producto.nombre,
      color: producto.color,
      talla: producto.talla?.nombre ?? null,
      precio: this.precioEfectivo(producto),
      precio_original: this.tieneOferta(producto) ? producto.precio : null,
      descuento_porcentaje: producto.descuento_porcentaje ?? null,
      imagen,
    });

    if (agregado) {
      this.cartToast.mostrar();
    }
  }
}
