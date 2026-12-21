import {
  Component,
  OnInit,
  OnDestroy,
  signal,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { NgClass } from '@angular/common';
import { ToastService } from '@ticketflow/shared-ui';

@Component({
  selector: 'store-countdown-timer',
  standalone: true,
  imports: [NgClass],
  template: `
    <div
      class="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg font-label text-label-sm transition-colors duration-state-change border"
      [ngClass]="isUrgent()
        ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border-light-error/40 dark:border-dark-error/40 animate-pulse'
        : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-outline-variant dark:border-dark-outline-variant'"
    >
      <span class="relative flex h-2.5 w-2.5 shrink-0">
        <span
          class="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
          [ngClass]="isUrgent() ? 'bg-light-error dark:bg-dark-error' : 'bg-light-primary dark:bg-dark-primary'"
        ></span>
        <span
          class="relative inline-flex rounded-full h-2.5 w-2.5"
          [ngClass]="isUrgent() ? 'bg-light-error dark:bg-dark-error' : 'bg-light-primary dark:bg-dark-primary'"
        ></span>
      </span>
      <span class="font-label text-label-sm">Tus boletos están reservados por:</span>
      <span
        class="font-mono text-mono-md font-bold tabular-nums"
        [ngClass]="isUrgent() ? 'text-light-error dark:text-dark-error' : 'text-light-primary dark:text-dark-primary'"
      >
        {{ formattedTime() }}
      </span>
    </div>
  `,
})
export class CountdownTimerComponent implements OnInit, OnDestroy {
  readonly expiryTime = input.required<number>(); // Unix timestamp in ms
  readonly timerExpired = output<void>();

  private readonly toast = inject(ToastService);
  private hasWarned = false;

  readonly remainingSeconds = signal<number>(0);
  private intervalId: ReturnType<typeof setInterval> | null = null;

  readonly formattedTime = computed(() => {
    const total = Math.max(0, this.remainingSeconds());
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(mins)}:${pad(secs)}`;
  });

  readonly isUrgent = computed(() => this.remainingSeconds() < 120);

  ngOnInit(): void {
    this.updateRemaining();
    this.intervalId = setInterval(() => {
      this.updateRemaining();
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }

  private updateRemaining(): void {
    const now = Date.now();
    const diff = Math.max(0, Math.floor((this.expiryTime() - now) / 1000));
    this.remainingSeconds.set(diff);

    if (diff >= 120) {
      this.hasWarned = false;
    } else if (diff > 0 && diff < 120 && !this.hasWarned) {
      this.hasWarned = true;
      this.toast.warning(
        '¡Atención!',
        'Quedan menos de 2 minutos para completar tu compra antes de liberar los boletos.'
      );
    }

    if (diff <= 0) {
      if (this.intervalId) {
        clearInterval(this.intervalId);
        this.intervalId = null;
      }
      this.timerExpired.emit();
    }
  }
}

