import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Paginated } from '../../core/models/paginated';
import {
  Proveedor,
  ProveedorDatos,
  ProveedorFiltros,
  TIPO_PROVEEDOR_ETIQUETAS,
  TIPOS_PROVEEDOR,
  TipoProveedor,
} from '../../core/models/proveedor';
import { ProveedoresService } from '../../core/services/proveedores.service';
import { CambioEvento, CambiosService } from '../../core/services/cambios.service';
import { ToastService } from '../../core/services/toast.service';
import { BadgeComponent } from '../../shared/components/badge/badge';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state';
import { ModalComponent } from '../../shared/components/modal/modal';
import { NotificationCenterComponent } from '../../shared/components/notification-center/notification-center';
import { PaginatorComponent } from '../../shared/components/paginator/paginator';
import { SpinnerComponent } from '../../shared/components/spinner/spinner';
<<<<<<< HEAD
import { AutosuggestComponent } from '../../shared/components/autosuggest/autosuggest.component';
import { debounceTime, distinctUntilChanged, switchMap, catchError, of, map, Subject, Subscription } from 'rxjs';
=======
import { debounceTime, distinctUntilChanged, switchMap, catchError, of, map, Subject, Subscription, filter } from 'rxjs';
>>>>>>> aef984f4b371732a844c35f5b706797511d6f77c

interface Formulario {
  nombre: string;
  contacto: string;
  telefono: string;
  ciudad: string;
  tipo: TipoProveedor;
  nota: string;
  activo: boolean;
}

function formularioVacio(): Formulario {
  return {
    nombre: '',
    contacto: '',
    telefono: '',
    ciudad: '',
    tipo: 'otro',
    nota: '',
    activo: true,
  };
}

interface FiltrosVista {
  busqueda: string;
  tipo: TipoProveedor | '';
  activo: '' | 'activos' | 'inactivos';
}

@Component({
  imports: [
    FormsModule,
    DatePipe,
    BadgeComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    ModalComponent,
    NotificationCenterComponent,
    PaginatorComponent,
    SpinnerComponent,
    AutosuggestComponent,
  ],
  selector: 'app-proveedores',
  standalone: true,
  styleUrl: './proveedores.scss',
  templateUrl: './proveedores.html',
})
export class ProveedoresComponent implements OnInit {
  private readonly proveedoresService = inject(ProveedoresService);
  private readonly toast = inject(ToastService);
  private readonly cambios = inject(CambiosService);
  private readonly destroyRef = inject(DestroyRef);

  readonly etiquetasTipo = TIPO_PROVEEDOR_ETIQUETAS;
  readonly tipos = TIPOS_PROVEEDOR;

  readonly filtros = signal<FiltrosVista>({ busqueda: '', tipo: '', activo: '' });

  readonly proveedores = signal<Proveedor[]>([]);
  readonly resultados = signal<Paginated<Proveedor> | null>(null);
  readonly pagina = signal(1);
  readonly perPage = signal(10);
  readonly cargando = signal(true);

  readonly nombresSugeridos = signal<string[]>([]);
  readonly ciudadesSugeridas = signal<string[]>([]);

  readonly modalAbierto = signal(false);
  readonly editando = signal<Proveedor | null>(null);
  readonly guardando = signal(false);
  readonly errorFormulario = signal('');
  form: Formulario = formularioVacio();

  readonly detalle = signal<Proveedor | null>(null);
  readonly detalleAbierto = signal(false);
  readonly cargandoDetalle = signal(false);

  eliminarObjetivo: Proveedor | null = null;
  alternandoId: number | null = null;

  private readonly buscar$ = new Subject<string>();
  private buscarSubscription: Subscription | null = null;

  ngOnInit(): void {
    this.cargar();
<<<<<<< HEAD
    this.cargarSugerencias();
=======
    this.escucharCambios();
>>>>>>> aef984f4b371732a844c35f5b706797511d6f77c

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

<<<<<<< HEAD
  private cargarSugerencias(): void {
    this.proveedoresService.listar().subscribe({
      next: (res) => {
        const proveedores = res.data ?? [];
        this.nombresSugeridos.set(this.extraerSugerencias(proveedores, 'nombre'));
        this.ciudadesSugeridas.set(this.extraerSugerencias(proveedores, 'ciudad'));
      },
      error: () => undefined,
    });
  }

  private extraerSugerencias<T>(items: T[], campo: keyof T): string[] {
    const visto = new Set<string>();
    const resultado: string[] = [];
    for (const item of items) {
      const valor = String(item[campo] ?? '').trim();
      if (!valor) continue;
      const clave = valor.toLowerCase();
      if (visto.has(clave)) continue;
      visto.add(clave);
      resultado.push(valor);
    }
    return resultado;
=======
  private escucharCambios(): void {
    this.cambios.cambios$
      .pipe(
        filter((cambios: CambioEvento[]) => cambios.some((cambio) => cambio.tipo.startsWith('proveedor_'))),
        debounceTime(500),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (!this.cargando()) {
          this.cargar();
        }
      });
>>>>>>> aef984f4b371732a844c35f5b706797511d6f77c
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
    const f = this.filtros();
    return this.proveedoresService.listarPaginado({
      busqueda: texto || undefined,
      tipo: f.tipo || undefined,
      activo: f.activo === 'activos' ? true : f.activo === 'inactivos' ? false : null,
      page: this.pagina(),
      per_page: this.perPage(),
    }).pipe(
      map(res => {
        this.cargando.set(false);
        if (res.success && res.data) {
          this.resultados.set(res.data);
          this.proveedores.set(res.data.data);
        }
      }),
      catchError(err => {
        this.cargando.set(false);
        this.toast.error(err.message ?? 'No se pudieron cargar los proveedores.');
        return of(null);
      })
    );
  }

  onBuscar(): void {
    this.pagina.set(1);
    this.cargar();
  }

  private filtrosServicio(): ProveedorFiltros {
    const f = this.filtros();
    return {
      busqueda: f.busqueda || undefined,
      tipo: f.tipo || undefined,
      activo: f.activo === 'activos' ? true : f.activo === 'inactivos' ? false : null,
    };
  }

  limpiarFiltros(): void {
    this.filtros.set({ busqueda: '', tipo: '', activo: '' });
    this.onBuscar();
  }

  onPagina(nueva: number): void {
    this.pagina.set(nueva);
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.proveedoresService
      .listarPaginado({
        ...this.filtrosServicio(),
        page: this.pagina(),
        per_page: this.perPage(),
      })
      .subscribe({
        next: (res) => {
          this.cargando.set(false);
          if (res.success && res.data) {
            this.resultados.set(res.data);
            this.proveedores.set(res.data.data);

            if (this.pagina() > res.data.last_page) {
              this.pagina.set(res.data.last_page);
              this.cargar();
            }
          }
        },
        error: (err) => {
          this.cargando.set(false);
          this.toast.error(err.message ?? 'No se pudieron cargar los proveedores.');
        },
      });
  }

  abrirCrear(): void {
    this.editando.set(null);
    this.form = formularioVacio();
    this.errorFormulario.set('');
    this.modalAbierto.set(true);
  }

  abrirEditar(proveedor: Proveedor): void {
    this.editando.set(proveedor);
    this.form = {
      nombre: proveedor.nombre,
      contacto: proveedor.contacto ?? '',
      telefono: proveedor.telefono ?? '',
      ciudad: proveedor.ciudad ?? '',
      tipo: proveedor.tipo,
      nota: proveedor.nota ?? '',
      activo: proveedor.activo,
    };
    this.errorFormulario.set('');
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    this.modalAbierto.set(false);
    this.editando.set(null);
  }

  verDetalle(proveedor: Proveedor): void {
    this.detalle.set(proveedor);
    this.detalleAbierto.set(true);
    this.cargandoDetalle.set(true);

    this.proveedoresService.detalle(proveedor.id).subscribe({
      next: (res) => {
        this.cargandoDetalle.set(false);
        if (res.success && res.data) {
          this.detalle.set(res.data);
        }
      },
      error: (err) => {
        this.cargandoDetalle.set(false);
        this.toast.error(err.message ?? 'No se pudo cargar el proveedor.');
      },
    });
  }

  cerrarDetalle(): void {
    this.detalleAbierto.set(false);
    this.detalle.set(null);
  }

  guardar(): void {
    if (this.guardando()) {
      return;
    }

    const f = this.form;
    if (!f.nombre.trim()) {
      this.errorFormulario.set('Indicá el nombre del proveedor.');
      return;
    }

    const datos: ProveedorDatos = {
      nombre: f.nombre.trim(),
      contacto: f.contacto.trim() || null,
      telefono: f.telefono.trim() || null,
      ciudad: f.ciudad.trim() || null,
      tipo: f.tipo,
      nota: f.nota.trim() || null,
      activo: f.activo,
    };

    this.errorFormulario.set('');
    this.guardando.set(true);

    const editando = this.editando();
    const peticion = editando
      ? this.proveedoresService.actualizar(editando.id, datos)
      : this.proveedoresService.crear(datos);

    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        this.toast.success(editando ? 'Proveedor actualizado.' : 'Proveedor creado.');
        this.cerrarModal();
        this.cargar();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorFormulario.set(this.extraerMensaje(err, 'No se pudo guardar el proveedor.'));
      },
    });
  }

  alternarActivo(proveedor: Proveedor): void {
    if (this.alternandoId !== null) {
      return;
    }

    this.alternandoId = proveedor.id;
    this.proveedoresService.cambiarEstado(proveedor.id, !proveedor.activo).subscribe({
      next: () => {
        this.alternandoId = null;
        this.toast.success(proveedor.activo ? 'Proveedor desactivado.' : 'Proveedor activado.');
        this.cargar();
      },
      error: (err) => {
        this.alternandoId = null;
        this.toast.error(this.extraerMensaje(err, 'No se pudo cambiar el estado.'));
      },
    });
  }

  pedirEliminar(proveedor: Proveedor): void {
    this.eliminarObjetivo = proveedor;
  }

  cancelarEliminar(): void {
    this.eliminarObjetivo = null;
  }

  confirmarEliminar(): void {
    const proveedor = this.eliminarObjetivo;
    if (!proveedor) {
      return;
    }

    this.eliminarObjetivo = null;
    this.alternandoId = proveedor.id;

    this.proveedoresService.eliminar(proveedor.id).subscribe({
      next: () => {
        this.alternandoId = null;
        this.toast.success('Proveedor eliminado.');
        this.cargar();
      },
      error: (err) => {
        this.alternandoId = null;
        this.toast.error(this.extraerMensaje(err, 'No se pudo eliminar el proveedor.'));
      },
    });
  }

  tipoTexto(proveedor: Proveedor): string {
    return this.etiquetasTipo[proveedor.tipo] ?? proveedor.tipo;
  }

  private extraerMensaje(err: { message?: string; errors?: Record<string, string[]> | null }, porDefecto: string): string {
    const errores = err.errors;
    if (errores && typeof errores === 'object') {
      const primera = Object.values(errores).flat()[0];
      if (typeof primera === 'string') {
        return primera;
      }
    }
    return err.message ?? porDefecto;
  }
}
