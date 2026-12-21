import { Component, input } from '@angular/core';


@Component({
  selector: 'tf-card',
  standalone: true,
  imports: [],
  template: `
    <div [class]="cardClasses">
      @if (title(); as cardTitle) {
        <div class="px-6 py-4 border-b border-outline-variant/30">
          <h3 class="text-lg font-semibold text-on-surface">{{ cardTitle }}</h3>
          @if (subtitle(); as cardSubtitle) {
            <p class="text-sm text-on-surface-variant mt-0.5">{{ cardSubtitle }}</p>
          }
        </div>
      }
      <div [class]="bodyClasses">
        <ng-content />
      </div>
    </div>
    `,
})
export class CardComponent {
  readonly title = input<string>();
  readonly subtitle = input<string>();
  readonly padding = input<'none' | 'sm' | 'md' | 'lg'>('md');
  readonly shadow = input<'none' | 'sm' | 'md'>('sm');

  get cardClasses(): string {
    const shadows: Record<'none' | 'sm' | 'md', string> = {
      none: '',
      sm: 'shadow-sm',
      md: 'shadow-md',
    };
    return `bg-surface rounded-2xl border border-outline-variant/30 overflow-hidden ${shadows[this.shadow()]}`;
  }

  get bodyClasses(): string {
    const paddings: Record<'none' | 'sm' | 'md' | 'lg', string> = {
      none: '',
      sm: 'p-4',
      md: 'p-6',
      lg: 'p-8',
    };
    return paddings[this.padding()];
  }
}
