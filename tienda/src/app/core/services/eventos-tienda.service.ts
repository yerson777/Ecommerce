import { Injectable, inject, signal } from '@angular/core';
import { interval, Subject, Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface EventoTiendaTiempoReal {
  tipo: string;
  data: unknown;
}

/**
 * Canal de eventos público (SSE) para la tienda. Sin autenticación.
 *
 * Se conecta, se reconecta con espera creciente y cae a polling si el canal
 * falla. Solo reemite eventos; las pantallas se suscriben en fases futuras.
 * Nunca lleva datos sensibles: solo tipo de evento e id de producto.
 */
@Injectable({ providedIn: 'root' })
export class EventosTiendaService {
  private readonly eventos$ = new Subject<EventoTiendaTiempoReal>();
  readonly conectado = signal(false);

  private eventoSource?: EventSource;
  private reconectarTimer?: ReturnType<typeof setTimeout>;
  private pollingTimer?: Subscription;
  private intentosReconexion = 0;
  private readonly MAX_INTENTOS = 6;
  private readonly BACKOFF_BASE_MS = 1000;
  private readonly POLLING_MS = 30_000;

  conectar(): void {
    this.desconectarInterno();

    const url = `${environment.apiUrl}/store/eventos/stream`;

    try {
      this.eventoSource = new EventSource(url);
    } catch {
      this.iniciarFallbackPolling();
      return;
    }

    this.eventoSource.onopen = () => {
      this.conectado.set(true);
      this.intentosReconexion = 0;
    };

    this.eventoSource.onmessage = (evt) => {
      let datos: unknown;
      try {
        datos = JSON.parse(evt.data);
      } catch {
        datos = evt.data;
      }
      this.eventos$.next({ tipo: evt.type || 'mensaje', data: datos });
    };

    this.eventoSource.onerror = () => {
      this.conectado.set(false);
      this.eventoSource?.close();
      this.eventoSource = undefined;
      this.programarReconexion();
    };
  }

  private programarReconexion(): void {
    if (this.intentosReconexion >= this.MAX_INTENTOS) {
      this.iniciarFallbackPolling();
      return;
    }

    const espera = Math.min(this.BACKOFF_BASE_MS * 2 ** this.intentosReconexion, 30_000);
    this.intentosReconexion++;
    this.reconectarTimer = setTimeout(() => this.conectar(), espera);
  }

  private iniciarFallbackPolling(): void {
    this.conectado.set(false);
    this.pollingTimer = interval(this.POLLING_MS).subscribe({
      next: () => undefined,
      error: () => undefined,
    });
  }

  private desconectarInterno(): void {
    this.eventoSource?.close();
    this.eventoSource = undefined;

    if (this.reconectarTimer) {
      clearTimeout(this.reconectarTimer);
      this.reconectarTimer = undefined;
    }

    if (this.pollingTimer) {
      this.pollingTimer.unsubscribe();
      this.pollingTimer = undefined;
    }

    this.conectado.set(false);
  }

  desconectar(): void {
    this.desconectarInterno();
  }

  /** Las pantallas se suscriben y filtran por tipo en fases futuras. */
  on(): Subject<EventoTiendaTiempoReal> {
    return this.eventos$;
  }
}
