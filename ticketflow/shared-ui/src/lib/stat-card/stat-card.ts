import { Component, input } from '@angular/core';


@Component({
  selector: 'tf-stat-card',
  standalone: true,
  imports: [],
  template: `
    <div class="bg-inverse-surface border border-outline-variant/20 rounded-2xl p-6 flex flex-col gap-2 relative overflow-hidden shadow-sm">
      <div class="flex items-center justify-between">
        <p class="text-inverse-on-surface/70 text-xs font-bold uppercase tracking-wider">{{ label() }}</p>
        @if (icon(); as iconClass) {
          <i [class]="iconClass + ' text-secondary text-lg'"></i>
        }
      </div>
      <p class="text-secondary text-3xl font-extrabold font-mono tracking-tight">{{ value() }}</p>
      @if (description(); as desc) {
        <p class="text-inverse-on-surface/50 text-xs">{{ desc }}</p>
      }
    </div>
    `,
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly description = input<string>();
  readonly icon = input<string>();
}
