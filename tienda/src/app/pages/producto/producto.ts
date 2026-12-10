import { Component, DestroyRef, ElementRef, HostListener, OnInit, inject, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { debounceTime, filter } from 'rxjs';
import { CambioEvento, CambiosService } from '../../core/services/cambios.service';
import { CatalogoService } from '../../core/services/catalogo.service';
import { CartService } from '../../core/services/cart.service';
import { CartToastService } from '../../core/services/cart-toast.service';
import { ProductoPublico, ImagenPublica } from '../../core/models/producto';
import { formatearPrecio, precioEfectivo, tieneOferta } from '../../core/utils/precio';
import { imagenPrincipal, imagenPrincipalVariante } from '../../core/utils/producto';

@Component({
  imports: [CommonModule, RouterLink],
  selector: 'app-producto',
  styleUrl: './producto.scss',
  templateUrl: './producto.html',
})
export class ProductoComponent implements OnInit {
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly producto = signal<ProductoPublico | null>(null);
  readonly fotoActiva = signal<string | null>(null);

  private readonly cartToast = inject(CartToastService);
  private readonly cambios = inject(CambiosService);
  private readonly destroyRef = inject(DestroyRef);

  readonly zoomActivo = signal(false);
  readonly zoomImagenEstilo = signal<Record<string, string>>({});

  readonly relacionados = signal<ProductoPublico[]>([]);
  readonly flechasRelacionados = signal({ alInicio: true, alFinal: false });
  readonly hayDesbordeRelacionados = signal(false);
  readonly alturaMediaRelacionados = signal(0);

  @ViewChild('zoomOrigen', { static: false })
  private zoomOrigen?: ElementRef<HTMLElement>;

  @ViewChild('relacionadosPista', { static: false })
  private relacionadosPista?: ElementRef<HTMLElement>;

  private productoId = 0;
  private solicitudProducto = 0;
  private solicitudRelacionados = 0;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly catalogo: CatalogoService,
    private readonly carrito: CartService,
  ) {}

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      if (!Number.isInteger(id) || id <= 0) {
        this.router.navigate(['/']);
        return;
      }
      this.productoId = id;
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
              cambio.tipo.startsWith('producto_') ||
              cambio.tipo.startsWith('oferta_'),
          ),
        ),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((cambios) => {
        const cambiaOferta = cambios.some((cambio) => cambio.tipo.startsWith('oferta_'));
        const cambiaActual = cambios.some(
          (cambio) => cambio.tipo.startsWith('producto_') && cambio.entidad_id === this.productoId,
        );
        const cambiaOtroProducto = cambios.some(
          (cambio) => cambio.tipo.startsWith('producto_') && cambio.entidad_id !== this.productoId,
        );

        if (cambiaActual || cambiaOferta) {
          this.cargar(true);
        }
        if (cambiaOtroProducto || cambiaOferta) {
          this.cargarRelacionados();
        }
      });
  }

  readonly formatearPrecio = formatearPrecio;
  readonly precioEfectivo = precioEfectivo;
  readonly tieneOferta = tieneOferta;

  enCarrito(): boolean {
    return this.carrito.contiene(this.productoId);
  }

  lineasDescripcion(texto: string | null | undefined): string[] {
    return texto ? texto.split(/\r?\n/) : [];
  }

  esTituloDescripcion(linea: string): boolean {
    return linea.trimEnd().endsWith(':');
  }

  esVinetaDescripcion(linea: string): boolean {
    return linea.trimStart().startsWith('•');
  }

  rastrearLinea(indice: number): number {
    return indice;
  }

  cargar(silencioso = false): void {
    const solicitud = ++this.solicitudProducto;
    if (!silencioso) {
      this.cargando.set(true);
      this.error.set(null);
      this.relacionados.set([]);
      this.flechasRelacionados.set({ alInicio: true, alFinal: false });
      this.hayDesbordeRelacionados.set(false);
    }
    this.catalogo.detalle(this.productoId).subscribe({
      next: (res) => {
        if (solicitud !== this.solicitudProducto) {
          return;
        }
        const producto = res.data;
        this.error.set(null);
        if (!producto) {
          this.producto.set(null);
          this.error.set('Esta prenda ya no está disponible.');
          this.cargando.set(false);
          return;
        }
        this.producto.set(producto);
        const fotoActual = this.fotoActiva();
        const fotoSigue = fotoActual !== null
          && producto.imagenes.some((imagen) => imagen.url === fotoActual);
        if (!silencioso || !fotoSigue) {
          this.fotoActiva.set(imagenPrincipal(producto));
        }
        this.cargando.set(false);
        if (!silencioso) {
          this.cargarRelacionados();
        }
      },
      error: () => {
        if (solicitud !== this.solicitudProducto) {
          return;
        }
        if (!silencioso) {
          this.error.set('No pudimos cargar la prenda. Probá de nuevo en unos minutos.');
        }
        this.cargando.set(false);
      },
    });
  }

  private cargarRelacionados(): void {
    const solicitud = ++this.solicitudRelacionados;
    this.catalogo.relacionados(this.productoId).subscribe({
      next: (res) => {
        if (solicitud !== this.solicitudRelacionados) {
          return;
        }
        const actual = this.producto();
        const filtrados = (res.data ?? []).filter((p) => {
          if (p.id === actual?.id) {
            return false;
          }
          if (p.estado !== 'disponible') {
            return false;
          }
          const categoria = p.categoria?.nombre?.trim().toLowerCase();
          if (categoria !== 'vestidos' && categoria !== 'enterizos') {
            return false;
          }
          if (!actual?.talla || !p.talla || p.talla.id !== actual.talla.id) {
            return false;
          }
          return true;
        });
        this.relacionados.set(filtrados);
        // Espera a que la pista se renderice antes de calcular los límites.
        requestAnimationFrame(() => this.actualizarFlechasRelacionados());
      },
      error: () => undefined,
    });
  }

  readonly imagenRelacionado = (producto: ProductoPublico) => imagenPrincipalVariante(producto, 'thumb');

  verRelacionado(id: number): void {
    this.router.navigate(['/producto', id]);
  }

  trackByImagen(_indice: number, imagen: ImagenPublica): string {
    return imagen.url;
  }

  trackByRelacionado(_indice: number, producto: ProductoPublico): number {
    return producto.id;
  }

  desplazarRelacionados(direccion: number): void {
    const pista = this.relacionadosPista?.nativeElement;
    if (!pista) {
      return;
    }
    const maxScroll = Math.max(0, pista.scrollWidth - pista.clientWidth);
    const destino = Math.min(Math.max(0, pista.scrollLeft + direccion * pista.clientWidth), maxScroll);
    pista.scrollTo({ left: destino, behavior: 'smooth' });
  }

  actualizarFlechasRelacionados(): void {
    const pista = this.relacionadosPista?.nativeElement;
    if (!pista) {
      return;
    }
    const limite = 1;
    this.hayDesbordeRelacionados.set(pista.scrollWidth > pista.clientWidth + limite);
    this.flechasRelacionados.set({
      alInicio: pista.scrollLeft <= limite,
      alFinal: pista.scrollLeft + pista.clientWidth >= pista.scrollWidth - limite,
    });

    // Centra las flechas verticalmente en la tarjeta sin tapar el texto.
    const tarjeta = pista.querySelector<HTMLElement>('.rel-card');
    if (tarjeta) {
      this.alturaMediaRelacionados.set(Math.max(0, Math.round(tarjeta.offsetHeight / 2)));
    }
  }

  @HostListener('window:resize')
  onResize(): void {
    this.actualizarFlechasRelacionados();
  }

  cambiarFoto(url: string): void {
    this.fotoActiva.set(url);
    this.zoomActivo.set(false);
    this.zoomImagenEstilo.set({});
  }

  private imagenActual() {
    return this.producto()?.imagenes.find((imagen) => imagen.url === this.fotoActiva()) ?? this.producto()?.imagenes[0];
  }

  fotoGrandeUrl(): string | null {
    const imagen = this.imagenActual();
    return imagen ? (imagen.url_large ?? imagen.url) : null;
  }

  fotoThumbUrl(): string | null {
    const imagen = this.imagenActual();
    return imagen ? (imagen.url_thumb ?? imagen.url) : null;
  }

  onZoomEntrar(evento: PointerEvent): void {
    if (evento.pointerType !== 'mouse') {
      return;
    }
    this.onZoomMover(evento);
  }

  onZoomMover(evento: PointerEvent): void {
    if (evento.pointerType !== 'mouse') {
      return;
    }

    const origen = this.zoomOrigen?.nativeElement;
    if (!origen) {
      return;
    }

    const imagen = origen.querySelector<HTMLImageElement>('img.foto-grande');
    const rect = origen.getBoundingClientRect();
    if (!imagen || rect.width === 0 || rect.height === 0 || !imagen.naturalWidth || !imagen.naturalHeight) {
      return;
    }

    const escala = Math.min(rect.width / imagen.naturalWidth, rect.height / imagen.naturalHeight);
    const anchoVisible = imagen.naturalWidth * escala;
    const altoVisible = imagen.naturalHeight * escala;
    const offsetX = (rect.width - anchoVisible) / 2;
    const offsetY = (rect.height - altoVisible) / 2;

    const mx = evento.clientX - rect.left;
    const my = evento.clientY - rect.top;

    const dentro =
      mx >= offsetX && mx <= offsetX + anchoVisible &&
      my >= offsetY && my <= offsetY + altoVisible;

    if (!dentro) {
      this.zoomActivo.set(false);
      this.zoomImagenEstilo.set({});
      return;
    }

    const x = this.acotar((mx - offsetX) / anchoVisible, 0, 1);
    const y = this.acotar((my - offsetY) / altoVisible, 0, 1);

    this.zoomActivo.set(true);
    this.zoomImagenEstilo.set({
      'transform-origin': `${x * 100}% ${y * 100}%`,
      transform: 'scale(2)',
    });
  }

  onZoomSalir(): void {
    this.zoomActivo.set(false);
    this.zoomImagenEstilo.set({});
  }

  onFotoCargada(evento: Event): void {
    const imagen = evento.target as HTMLImageElement;
    if (!imagen.naturalWidth || !imagen.naturalHeight) {
      return;
    }
    const marco = imagen.closest('.zoom-marco') as HTMLElement | null;
    marco?.style.setProperty('--foto-ratio', `${imagen.naturalWidth / imagen.naturalHeight}`);
  }

  private acotar(valor: number, minimo: number, maximo: number): number {
    return Math.min(Math.max(valor, minimo), maximo);
  }

  agregarAlCarrito(): void {
    const producto = this.producto();
    if (!producto || this.enCarrito()) {
      return;
    }
    this.carrito.agregar({
      producto_id: producto.id,
      codigo: producto.codigo,
      nombre: producto.nombre,
      color: producto.color,
      talla: producto.talla?.nombre ?? null,
      precio: this.precioEfectivo(producto),
      precio_original: this.tieneOferta(producto) ? producto.precio : null,
      descuento_porcentaje: producto.descuento_porcentaje ?? null,
      imagen: this.fotoThumbUrl(),
    });

    this.cartToast.cerrar();
    this.router.navigate(['/carrito']);
  }
}
