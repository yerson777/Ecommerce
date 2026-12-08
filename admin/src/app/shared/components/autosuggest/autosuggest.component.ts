import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  signal,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-autosuggest',
  imports: [CommonModule, FormsModule],
  standalone: true,
  styleUrl: './autosuggest.component.scss',
  templateUrl: './autosuggest.component.html',
})
export class AutosuggestComponent implements OnChanges, OnDestroy {
  @Input() sugerencias: string[] = [];
  @Input() valor = '';
  @Input() minLetras = 2;
  @Input() maximo = 6;

  @Output() valorChange = new EventEmitter<string>();

  @ViewChild('inputAutosuggest') inputRef!: ElementRef<HTMLInputElement>;

  readonly texto = signal('');
  readonly abiertas = signal(false);
  readonly filtro = signal<string[]>([]);
  readonly indice = signal(-1);

  private cerrarTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  ngOnChanges(cambios: SimpleChanges): void {
    if (cambios['valor'] && this.valor !== this.texto()) {
      this.texto.set(this.valor ?? '');
    }
  }

  onTextoCambiado(valor: string): void {
    this.texto.set(valor);
    this.valor = valor;
    this.valorChange.emit(valor);
    this.abrir();
  }

  private normalizar(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  private aplicarFiltro(): void {
    const q = this.normalizar(this.texto());
    if (q.length < this.minLetras) {
      this.filtro.set([]);
      return;
    }

    const empiezan: string[] = [];
    const contienen: string[] = [];
    const visto = new Set<string>();

    for (const s of this.sugerencias) {
      const sn = this.normalizar(s);
      if (visto.has(sn)) continue;
      visto.add(sn);

      if (sn.startsWith(q)) {
        empiezan.push(s);
      } else if (sn.includes(q)) {
        contienen.push(s);
      }
    }

    this.filtro.set([...empiezan, ...contienen].slice(0, this.maximo));
    this.indice.set(-1);
  }

  @HostListener('document:click', ['$event.target'])
  onClickOutside(target: EventTarget | null): void {
    if (!(target instanceof Node)) return;
    if (this.host.nativeElement.contains(target)) return;
    this.cerrar();
  }

  abrir(): void {
    this.cancelarCierre();
    this.abiertas.set(true);
    this.aplicarFiltro();
  }

  onBlur(): void {
    this.cancelarCierre();
    this.cerrarTimer = setTimeout(() => this.cerrar(), 150);
  }

  ngOnDestroy(): void {
    this.cancelarCierre();
  }

  private cancelarCierre(): void {
    if (this.cerrarTimer !== undefined) {
      clearTimeout(this.cerrarTimer);
      this.cerrarTimer = undefined;
    }
  }

  cerrar(): void {
    this.abiertas.set(false);
    this.indice.set(-1);
  }

  seleccionar(sugerencia: string): void {
    this.texto.set(sugerencia);
    this.valor = sugerencia;
    this.valorChange.emit(sugerencia);
    this.cerrar();
  }

  subir(): void {
    if (this.filtro().length === 0) return;
    this.indice.set((this.indice() - 1 + this.filtro().length) % this.filtro().length);
  }

  bajar(): void {
    if (this.filtro().length === 0) return;
    this.indice.set((this.indice() + 1) % this.filtro().length);
  }

  enter(): void {
    const actual = this.filtro()[this.indice()];
    if (actual) {
      this.seleccionar(actual);
    } else {
      this.cerrar();
    }
  }
}
