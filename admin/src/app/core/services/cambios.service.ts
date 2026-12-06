import { HttpClient } from '@angular/common/http';
import { Injectable, NgZone, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response';

export interface CambioEvento {
  id: number;
  tipo: string;
  entidad_id: number | null;
  created_at: string;
}

export interface CambiosPayload {
  version: number;
  cambios: CambioEvento[];
}

const INTERVALO_MS = 8000;
const DELAYS_RESPALDO = [8000, 16000, 30000, 60000];

@Injectable({ providedIn: 'root' })
export class CambiosService {
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);

  private readonly cambiosSubject = new Subject<CambioEvento[]>();
  readonly cambios$ = this.cambiosSubject.asObservable();

  readonly version = signal<number | null>(null);

  private timer: ReturnType<typeof setTimeout> | null = null;
  private visibilityHandler: (() => void) | null = null;
  private fallos = 0;
  private activo = false;

  iniciar(): void {
    if (this.activo) {
      return;
    }

    this.activo = true;
    this.visibilityHandler = () => {
      if (document.hidden || !this.activo) {
        return;
      }
      this.reiniciarTimer(0);
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
    this.programar(0);
  }

  detener(): void {
    this.activo = false;
    this.reiniciarTimer(null);

    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }

    this.fallos = 0;
    this.version.set(null);
  }

  private reiniciarTimer(delay: number | null): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    if (delay !== null) {
      this.programar(delay);
    }
  }

  private programar(delay: number): void {
    if (!this.activo) {
      return;
    }

    this.timer = setTimeout(() => this.consultar(), delay);
  }

  private consultar(): void {
    if (!this.activo) {
      return;
    }

    if (document.hidden) {
      this.programar(INTERVALO_MS);
      return;
    }

    const params: Record<string, string> = {};
    if (this.version() !== null) {
      params['since'] = String(this.version());
    }

    this.http
      .get<ApiResponse<CambiosPayload>>(`${environment.apiUrl}/v1/admin/cambios`, { params })
      .subscribe({
        next: (respuesta) => {
          this.zone.run(() => {
            this.fallos = 0;
            const data = respuesta.data;

            if (!data) {
              return;
            }

            this.version.set(data.version);

            if (data.cambios.length > 0) {
              this.cambiosSubject.next(data.cambios);
            }
          });
          this.programar(INTERVALO_MS);
        },
        error: () => {
          this.zone.run(() => {
            const delay = DELAYS_RESPALDO[this.fallos] ?? INTERVALO_MS;
            this.fallos = Math.min(this.fallos + 1, DELAYS_RESPALDO.length - 1);
            this.programar(delay);
          });
        },
      });
  }
}
