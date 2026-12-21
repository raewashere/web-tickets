import { Component, input, output } from '@angular/core';

import { RouterModule } from '@angular/router';

export type EmptyStateIllustration = 'search' | 'tickets' | 'events' | 'wallet' | 'default';

@Component({
  selector: 'tf-empty-state',
  standalone: true,
  imports: [RouterModule],
  template: `
    <div class="py-16 sm:py-20 px-4 text-center space-y-6 max-w-md mx-auto">
      <!-- Vector / Illustration Backdrop -->
      <div class="relative w-28 h-28 mx-auto flex items-center justify-center">
        <div class="absolute inset-0 rounded-3xl bg-gradient-to-tr from-primary/10 via-secondary/10 to-tertiary/10 blur-xl transform rotate-6"></div>
        <div class="relative w-full h-full rounded-3xl border border-outline-variant/30 bg-surface/80 backdrop-blur-md shadow-lg flex items-center justify-center text-4xl text-on-surface-variant/40">
          <i [class]="iconClass"></i>
        </div>
      </div>
    
      <!-- Content -->
      <div class="space-y-2">
        <h3 class="text-lg sm:text-xl font-bold text-on-surface tracking-tight">
          {{ title() }}
        </h3>
        @if (description(); as desc) {
          <p class="text-xs sm:text-sm text-on-surface-variant leading-relaxed max-w-sm mx-auto">
            {{ desc }}
          </p>
        }
      </div>
    
      <!-- Actions -->
      @if (actionLabel(); as label) {
        <div class="pt-2">
          @if (actionRoute(); as route) {
            <a [routerLink]="route">
              <button
                type="button"
                class="px-5 py-2.5 rounded-2xl bg-primary hover:bg-primary/90 text-on-primary font-bold text-xs sm:text-sm shadow-md transition-all transform hover:-translate-y-0.5"
                >
                {{ label }}
              </button>
            </a>
          } @else {
            <button
              type="button"
              (click)="actionClicked.emit()"
              class="px-5 py-2.5 rounded-2xl bg-primary hover:bg-primary/90 text-on-primary font-bold text-xs sm:text-sm shadow-md transition-all transform hover:-translate-y-0.5"
              >
              {{ label }}
            </button>
          }
        </div>
      }
    </div>
    `,
})
export class EmptyStateComponent {
  readonly title = input('No hay información disponible');
  readonly description = input<string>();
  readonly icon = input('fa-solid fa-folder-open');
  readonly illustration = input<EmptyStateIllustration>('default');
  readonly actionLabel = input<string>();
  readonly actionRoute = input<string | string[]>();

  readonly actionClicked = output<void>();

  get iconClass(): string {
    const illustration = this.illustration();
    if (illustration === 'search') return 'fa-solid fa-magnifying-glass-chart text-primary';
    if (illustration === 'tickets') return 'fa-solid fa-ticket-simple text-primary';
    if (illustration === 'events') return 'fa-solid fa-calendar-xmark text-secondary';
    if (illustration === 'wallet') return 'fa-solid fa-wallet text-secondary';
    return this.icon();
  }
}
