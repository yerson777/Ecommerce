import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { BannerPublico, UbicacionBanner } from '../models/banner';
import { CatalogoService } from './catalogo.service';

const INTERVALO_MS = 5000;
const INTERVALO_REFRESCO_MS = 60000;

@Injectable()
export class BannerCarouselService implements OnDestroy {
  private readonly catalogo = inject(CatalogoService);
  private readonly router = inject(Router);

  readonly banners = signal<BannerPublico[]>([]);
  readonly activo = signal(0);

  private autoplay?: ReturnType<typeof setInterval>;
  private autoplayPermitido = true;
  private refresco?: ReturnType<typeof setInterval>;
  private solicitud?: Subscription;
  private ubicacion?: UbicacionBanner;
  private escuchandoVisibilidad = false;

  private readonly alCambiarVisibilidad = (): void => {
    if (document.visibilityState === 'visible') {
      this.refrescar();
      this.iniciarRefresco();
      return;
    }
    this.detenerRefresco();
  };

  cargar(opciones: { autoplayPermitido?: boolean; ubicacion?: UbicacionBanner } = {}): void {
    this.autoplayPermitido = opciones.autoplayPermitido ?? true;
    this.ubicacion = opciones.ubicacion;
    this.escucharVisibilidad();
    this.iniciarRefresco();
    this.solicitarBanners(true);
  }

  ir(indice: number): void {
    const total = this.banners().length;
    if (total === 0) {
      return;
    }
    this.activo.set(((indice % total) + total) % total);
    this.iniciarAutoplay();
  }

  anterior(): void {
    this.ir(this.activo() - 1);
  }

  siguiente(): void {
    this.ir(this.activo() + 1);
  }

  abrir(banner: BannerPublico): void {
    if (!banner.enlace) {
      return;
    }
    if (banner.enlace.startsWith('/')) {
      this.router.navigateByUrl(banner.enlace);
      return;
    }
    window.open(banner.enlace, '_blank', 'noopener');
  }

  destruir(): void {
    this.detenerAutoplay();
    this.detenerRefresco();
    if (this.escuchandoVisibilidad) {
      document.removeEventListener('visibilitychange', this.alCambiarVisibilidad);
      this.escuchandoVisibilidad = false;
    }
    this.solicitud?.unsubscribe();
    this.solicitud = undefined;
  }

  ngOnDestroy(): void {
    this.destruir();
  }

  private solicitarBanners(inicial: boolean): void {
    this.solicitud?.unsubscribe();
    this.solicitud = this.catalogo.banners(this.ubicacion).subscribe({
      next: (res) => {
        const nuevos = res.data ?? [];
        if (inicial) {
          this.banners.set(nuevos);
          this.activo.set(0);
          if (this.autoplayPermitido) {
            this.iniciarAutoplay();
          }
          return;
        }
        this.actualizarBanners(nuevos);
      },
      error: () => undefined,
    });
  }

  private refrescar(): void {
    this.solicitarBanners(false);
  }

  private actualizarBanners(nuevos: BannerPublico[]): void {
    const actuales = this.banners();
    if (this.sonIguales(actuales, nuevos)) {
      return;
    }
    const bannerActivo = actuales[this.activo()];
    const indiceActivo = bannerActivo
      ? nuevos.findIndex((banner) => banner.id === bannerActivo.id)
      : -1;
    this.banners.set(nuevos);
    this.activo.set(indiceActivo >= 0 ? indiceActivo : 0);
    if (!this.autoplayPermitido || nuevos.length < 2) {
      this.detenerAutoplay();
      return;
    }
    if (!this.autoplay) {
      this.iniciarAutoplay();
    }
  }

  private sonIguales(actuales: BannerPublico[], nuevos: BannerPublico[]): boolean {
    if (actuales.length !== nuevos.length) {
      return false;
    }
    return actuales.every((actual, indice) => {
      const nuevo = nuevos[indice];
      return actual.id === nuevo.id
        && actual.url === nuevo.url
        && actual.url_movil === nuevo.url_movil
        && actual.titulo === nuevo.titulo
        && actual.subtitulo === nuevo.subtitulo
        && actual.enlace === nuevo.enlace
        && actual.orden === nuevo.orden;
    });
  }

  private escucharVisibilidad(): void {
    if (this.escuchandoVisibilidad) {
      return;
    }
    document.addEventListener('visibilitychange', this.alCambiarVisibilidad);
    this.escuchandoVisibilidad = true;
  }

  private iniciarRefresco(): void {
    this.detenerRefresco();
    if (document.visibilityState !== 'visible') {
      return;
    }
    this.refresco = setInterval(() => this.refrescar(), INTERVALO_REFRESCO_MS);
  }

  private detenerRefresco(): void {
    if (this.refresco) {
      clearInterval(this.refresco);
      this.refresco = undefined;
    }
  }

  private avanzar(): void {
    const total = this.banners().length;
    if (total < 2) {
      return;
    }
    this.activo.set((this.activo() + 1) % total);
  }

  private iniciarAutoplay(): void {
    this.detenerAutoplay();
    if (this.banners().length < 2) {
      return;
    }
    this.autoplay = setInterval(() => this.avanzar(), INTERVALO_MS);
  }

  private detenerAutoplay(): void {
    if (this.autoplay) {
      clearInterval(this.autoplay);
      this.autoplay = undefined;
    }
  }
}
