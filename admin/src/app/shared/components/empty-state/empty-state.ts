import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ICON_NAMES, IconComponent } from '../icon/icon';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-empty-state',
  standalone: true,
  imports: [IconComponent],
  templateUrl: './empty-state.html',
  styleUrl: './empty-state.scss',
})
export class EmptyStateComponent {
  readonly icon = input('🗂');
  readonly title = input('Sin resultados');
  readonly message = input('');

  readonly esNombreIcono = computed(() => ICON_NAMES.has(this.icon()));
}