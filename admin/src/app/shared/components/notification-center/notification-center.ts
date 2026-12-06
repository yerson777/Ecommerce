import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, DestroyRef, ElementRef, HostListener, inject, OnInit, signal } from '@angular/core';
import { debounceTime, filter } from 'rxjs';
import { Router } from '@angular/router';
import { Notificacion, NotificacionesService } from '../../../core/services/notificaciones.service';
import { CambioEvento, CambiosService } from '../../../core/services/cambios.service';
import { ToastService } from '../../../core/services/toast.service';
import { IconComponent } from '../icon/icon';

const ICONO_POR_TIPO: Record<string, string> = {
  pedido_creado: 'package',
  pedido_confirmado: 'check-circle',
  pedido_cancelado: 'x-circle',
  pedido_completado: 'flag',
  pago_registrado: 'credit-card',
  pago_parcial: 'credit-card',
  pago_confirmado: 'wallet',
  comprobante_recibido: 'receipt',
  comprobante_rechazado: 'receipt',
  saldo_pendiente: 'clock',
};

@Component({
  imports: [IconComponent],
  selector: 'app-notification-center',
  standalone: true,
  styleUrl: './notification-center.scss',
  templateUrl: './notification-center.html',
})
export class NotificationCenterComponent implements OnInit {
  private readonly notificacionesService = inject(NotificacionesService);
  private readonly cambios = inject(CambiosService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly abierto = signal(false);
  readonly cargando = signal(false);
  readonly noLeidas = signal(0);
  readonly notificaciones = signal<Notificacion[]>([]);

  private ultimoConteo: number | null = null;

  ngOnInit(): void {
    this.cargar();

    this.cambios.cambios$
      .pipe(
        filter((cambios: CambioEvento[]) =>
          cambios.some(
            (cambio) =>
              cambio.tipo.startsWith('notificacion_') ||
              cambio.tipo.startsWith('pedido_') ||
              cambio.tipo.startsWith('pago_'),
          ),
        ),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.cargar());
  }

  cargar(): void {
    if (this.cargando()) {
      return;
    }

    this.cargando.set(true);

    this.notificacionesService.listar({ solo_no_leidas: true, por_pagina: 12 }).subscribe({
      next: (res) => {
        this.cargando.set(false);

        if (!res.success) {
          return;
        }

        this.notificaciones.set(res.data ?? []);
        const total = res.meta?.no_leidas ?? (res.data?.length ?? 0);
        this.noLeidas.set(total);

        if (this.ultimoConteo !== null && total > this.ultimoConteo) {
          this.toast.info('🔔 ¡Nueva actividad! Revisá los pedidos recién recibidos.');
        }

        this.ultimoConteo = total;
      },
      error: () => {
        this.cargando.set(false);
      },
    });
  }

  alternar(): void {
    this.abierto.update((abierto) => !abierto);
    if (this.abierto()) {
      this.cargar();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.abierto() && !this.host.nativeElement.contains(event.target as Node)) {
      this.abierto.set(false);
    }
  }

  cerrar(): void {
    this.abierto.set(false);
  }

  marcarTodasLeidas(): void {
    this.abierto.set(false);
    this.notificacionesService.marcarTodasLeidas().subscribe({
      next: () => {
        this.noLeidas.set(0);
        this.ultimoConteo = 0;
        this.notificaciones.set([]);
        this.toast.success('Notificaciones marcadas como leídas.');
      },
      error: () => undefined,
    });
  }

  irAPedidos(): void {
    this.abierto.set(false);
    this.router.navigate(['/pedidos']);
  }

  iconoTipo(tipo: string): string {
    return ICONO_POR_TIPO[tipo] ?? '🔔';
  }
}