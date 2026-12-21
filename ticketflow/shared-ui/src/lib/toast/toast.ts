import { Component, Injectable, signal, inject } from '@angular/core';


export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<ToastItem[]>([]);

  show(type: ToastType, title: string, message?: string, duration = 4000): void {
    const id = Math.random().toString(36).substring(2, 9);
    const item: ToastItem = { id, type, title, message, duration };
    this.toasts.update(list => [...list, item]);

    if (duration > 0) {
      setTimeout(() => this.remove(id), duration);
    }
  }

  success(title: string, message?: string, duration?: number): void {
    this.show('success', title, message, duration);
  }

  error(title: string, message?: string, duration?: number): void {
    this.show('error', title, message, duration);
  }

  info(title: string, message?: string, duration?: number): void {
    this.show('info', title, message, duration);
  }

  warning(title: string, message?: string, duration?: number): void {
    this.show('warning', title, message, duration);
  }

  remove(id: string): void {
    this.toasts.update(list => list.filter(t => t.id !== id));
  }
}

@Component({
  selector: 'tf-toast-container',
  standalone: true,
  template: `
    @if (toastService.toasts().length > 0) {
      <div
        class="fixed top-5 right-5 z-[9999] flex flex-col gap-3 max-w-sm w-full px-4 pointer-events-none"
        >
        @for (t of toastService.toasts(); track t) {
          <div
            class="pointer-events-auto flex items-start gap-3 p-4 rounded-2xl shadow-xl border backdrop-blur-md transition-all duration-300 transform translate-y-0"
        [class.bg-emerald-100]="t.type === 'success'" [class.text-emerald-950]="t.type === 'success'" [class.dark:bg-emerald-950]="t.type === 'success'" [class.dark:text-emerald-100]="t.type === 'success'" [class.border-emerald-300]="t.type === 'success'" [class.dark:border-emerald-800]="t.type === 'success'" [class.shadow-emerald-500/10]="t.type === 'success'" [class.bg-error-container]="t.type === 'error'" [class.text-on-error-container]="t.type === 'error'" [class.border-error/40]="t.type === 'error'" [class.shadow-error/10]="t.type === 'error'" [class.bg-primary-container]="t.type === 'info'" [class.text-on-primary-container]="t.type === 'info'" [class.border-primary/40]="t.type === 'info'" [class.shadow-primary/10]="t.type === 'info'" [class.bg-secondary-container]="t.type === 'warning'" [class.text-on-secondary-container]="t.type === 'warning'" [class.border-secondary/40]="t.type === 'warning'" [class.shadow-secondary/10]="t.type === 'warning'"
            >
            <!-- Icon -->
        <div class="text-xl flex-shrink-0 mt-0.5" [class.text-emerald-700]="t.type === 'success'" [class.dark:text-emerald-300]="t.type === 'success'" [class.text-error]="t.type === 'error'" [class.text-primary]="t.type === 'info'" [class.text-secondary]="t.type === 'warning'">
              @if (t.type === 'success') {
                <i class="fa-solid fa-circle-check"></i>
              }
              @if (t.type === 'error') {
                <i class="fa-solid fa-circle-exclamation"></i>
              }
              @if (t.type === 'info') {
                <i class="fa-solid fa-circle-info"></i>
              }
              @if (t.type === 'warning') {
                <i class="fa-solid fa-triangle-exclamation"></i>
              }
            </div>
            <!-- Content -->
            <div class="flex-1 min-w-0 space-y-0.5">
              <h4 class="text-sm font-extrabold leading-snug">{{ t.title }}</h4>
              @if (t.message) {
                <p class="text-xs opacity-90 leading-relaxed">{{ t.message }}</p>
              }
            </div>
            <!-- Close button -->
            <button
              type="button"
              (click)="toastService.remove(t.id)"
              class="opacity-60 hover:opacity-100 p-1 transition-opacity"
              >
              <i class="fa-solid fa-xmark text-xs"></i>
            </button>
          </div>
        }
      </div>
    }
    `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
