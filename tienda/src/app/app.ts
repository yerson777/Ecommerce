import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Header } from './components/header/header';
import { Footer } from './components/footer/footer';
import { CartToastComponent } from './components/cart-toast/cart-toast';
import { CambiosService } from './core/services/cambios.service';
import { ConfiguracionService } from './core/services/configuracion.service';

@Component({
  imports: [RouterOutlet, Header, Footer, CartToastComponent],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App implements OnInit, OnDestroy {
  readonly config = inject(ConfiguracionService);
  private readonly cambios = inject(CambiosService);

  ngOnInit(): void {
    this.cambios.iniciar();
  }

  ngOnDestroy(): void {
    this.cambios.detener();
  }
}