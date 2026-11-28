import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ICON_NAMES, IconComponent } from '../icon/icon';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-stat-card',
  standalone: true,
  imports: [IconComponent],
  templateUrl: './stat-card.html',
  styleUrl: './stat-card.scss',
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input<string>('');
  readonly icon = input<string>('');
  readonly tone = input<'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral'>('primary');

  readonly esNombreIcono = computed(() => ICON_NAMES.has(this.icon()));
}