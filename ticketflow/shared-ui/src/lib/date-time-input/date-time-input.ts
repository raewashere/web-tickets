import {
  Component,
  ElementRef,
  computed,
  forwardRef,
  input,
  signal,
  viewChild
} from '@angular/core';
import { NgClass } from '@angular/common';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';

export interface ParsedMxDate {
  year: number;
  month: number;
  day: number;
}

/**
 * Parses a strict dd/MM/yyyy string into calendar components.
 * Returns null if format or calendar day (e.g. 31/02/2026) is invalid.
 */
export function parseMxDateString(raw: string): ParsedMxDate | null {
  const trimmed = raw.trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) return null;

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }

  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Parses a strict 24h HH:mm string. Returns null if invalid.
 */
export function parseTime24String(raw: string): { hours: number; minutes: number } | null {
  const trimmed = raw.trim();
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return { hours, minutes };
}

/**
 * Formats an ISO-like date string (YYYY-MM-DD or YYYY-MM-DDTHH:mm) into dd/MM/yyyy and HH:mm.
 */
export function splitIsoToMxDisplay(value: string | null | undefined): {
  dateText: string;
  isoDate: string;
  timeText: string;
} {
  if (!value || typeof value !== 'string') {
    return { dateText: '', isoDate: '', timeText: '' };
  }
  const trimmed = value.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(trimmed);
  if (isoMatch) {
    const [, y, m, d, hh, mm] = isoMatch;
    return {
      dateText: `${d}/${m}/${y}`,
      isoDate: `${y}-${m}-${d}`,
      timeText: hh !== undefined && mm !== undefined ? `${hh}:${mm}` : '',
    };
  }

  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const y = parsed.getFullYear();
    const m = pad(parsed.getMonth() + 1);
    const d = pad(parsed.getDate());
    const hh = pad(parsed.getHours());
    const mm = pad(parsed.getMinutes());
    return {
      dateText: `${d}/${m}/${y}`,
      isoDate: `${y}-${m}-${d}`,
      timeText: `${hh}:${mm}`,
    };
  }

  return { dateText: '', isoDate: '', timeText: '' };
}

/**
 * Auto-formats numeric keystrokes into dd/MM/yyyy without trapping backspace.
 */
export function formatMxDateKeystroke(raw: string, previous: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  const isDeleting = raw.length < previous.length;
  if (isDeleting && raw.endsWith('/')) {
    return raw.slice(0, -1);
  }
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Auto-formats numeric keystrokes into HH:mm (24h).
 */
export function formatTime24Keystroke(raw: string, previous: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  const isDeleting = raw.length < previous.length;
  if (isDeleting && raw.endsWith(':')) {
    return raw.slice(0, -1);
  }
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

@Component({
  selector: 'tf-date-time-input',
  standalone: true,
  imports: [NgClass],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DateTimeInputComponent),
      multi: true,
    },
    {
      provide: NG_VALIDATORS,
      useExisting: forwardRef(() => DateTimeInputComponent),
      multi: true,
    },
  ],
  template: `
    <div class="flex flex-col gap-1">
      <div class="flex items-stretch gap-2">
        <!-- Visible dd/MM/yyyy text input + native calendar trigger -->
        <div class="relative flex-1 min-w-0">
          <input
            [id]="inputId() || null"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="10"
            [placeholder]="'dd/MM/aaaa'"
            [value]="dateText()"
            [disabled]="disabled()"
            [required]="required()"
            [attr.aria-label]="ariaLabel()"
            [attr.aria-invalid]="hasValidationError() ? 'true' : null"
            (input)="onDateTextInput($event)"
            (blur)="onFieldBlur()"
            class="w-full pl-3.5 pr-10 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 font-mono text-mono-md tabular-nums transition-colors disabled:opacity-50"
            [ngClass]="
              hasValidationError()
                ? 'border-light-error dark:border-dark-error focus:ring-light-error dark:focus:ring-dark-error'
                : 'border-light-outline-variant dark:border-dark-outline-variant focus:ring-light-primary dark:focus:ring-dark-primary'
            "
            />
    
          <!-- Hidden native date picker synced to dd/MM/yyyy -->
          <input
            #nativeDatePicker
            type="date"
            tabindex="-1"
            aria-hidden="true"
            [value]="nativeIsoDate()"
            [disabled]="disabled()"
            (change)="onNativeDatePicked($event)"
            class="sr-only"
            />
    
          <button
            type="button"
            [disabled]="disabled()"
            (click)="openCalendarPicker()"
            title="Elegir fecha en calendario"
            aria-label="Abrir calendario"
            class="absolute inset-y-0 right-0 px-3 flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors disabled:opacity-40"
            >
            <i class="fa-regular fa-calendar text-sm" aria-hidden="true"></i>
          </button>
        </div>
    
        <!-- Optional 24h HH:mm time input -->
        @if (includeTime()) {
          <div class="relative w-28 shrink-0">
            <input
              type="text"
              inputmode="numeric"
              autocomplete="off"
              maxlength="5"
              placeholder="20:00"
              [value]="timeText()"
              [disabled]="disabled()"
              [required]="required()"
              aria-label="Hora en formato 24 horas (HH:mm)"
              [attr.aria-invalid]="hasTimeError() ? 'true' : null"
              (input)="onTimeTextInput($event)"
              (blur)="onFieldBlur()"
              class="w-full pl-3 pr-8 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 font-mono text-mono-md tabular-nums transition-colors disabled:opacity-50"
            [ngClass]="
              hasTimeError()
                ? 'border-light-error dark:border-dark-error focus:ring-light-error dark:focus:ring-dark-error'
                : 'border-light-outline-variant dark:border-dark-outline-variant focus:ring-light-primary dark:focus:ring-dark-primary'
            "
              />
            <span
              class="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-light-on-surface-variant/75 dark:text-dark-on-surface-variant/75"
              aria-hidden="true"
              >
              <i class="fa-regular fa-clock text-xs"></i>
            </span>
          </div>
        }
      </div>
    
      <!-- Validation hint or readable es-MX preview -->
      @if (hasValidationError()) {
        <p
          class="font-body text-xs text-light-error dark:text-dark-error"
          >
          {{ validationErrorText() }}
        </p>
      }
    
      @if (showPreview() && !hasValidationError() && readablePreview()) {
        <p
          class="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
          {{ readablePreview() }}
        </p>
      }
    </div>
    `,
})
export class DateTimeInputComponent implements ControlValueAccessor, Validator {
  readonly nativeDatePicker = viewChild<ElementRef<HTMLInputElement>>('nativeDatePicker');

  readonly includeTime = input<boolean>(true);
  readonly required = input<boolean>(false);
  readonly inputId = input<string>('');
  readonly ariaLabel = input<string>('Fecha en formato dd/MM/aaaa');
  readonly showPreview = input<boolean>(false);
  readonly defaultTime = input<string>('20:00');

  readonly dateText = signal('');
  readonly timeText = signal('');
  readonly nativeIsoDate = signal('');
  readonly disabled = signal(false);
  readonly touched = signal(false);

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private onValidatorChange: () => void = () => undefined;

  readonly hasDateError = computed(() => {
    const raw = this.dateText().trim();
    if (!raw) return false;
    return parseMxDateString(raw) === null;
  });

  readonly hasTimeError = computed(() => {
    if (!this.includeTime()) return false;
    const rawTime = this.timeText().trim();
    if (!rawTime) return Boolean(this.dateText().trim()) && this.touched();
    return parseTime24String(rawTime) === null;
  });

  readonly hasValidationError = computed(
    () => (this.touched() || this.dateText().length === 10) && (this.hasDateError() || this.hasTimeError())
  );

  readonly validationErrorText = computed(() => {
    if (this.hasDateError()) {
      return 'Usa el formato dd/MM/aaaa (ej. 15/12/2026).';
    }
    if (this.hasTimeError()) {
      return 'Usa formato 24h HH:mm (ej. 20:00).';
    }
    return '';
  });

  readonly readablePreview = computed(() => {
    const parsedDate = parseMxDateString(this.dateText());
    if (!parsedDate) return '';

    if (this.includeTime()) {
      const parsedTime = parseTime24String(this.timeText());
      if (!parsedTime) return '';
      const d = new Date(
        parsedDate.year,
        parsedDate.month - 1,
        parsedDate.day,
        parsedTime.hours,
        parsedTime.minutes
      );
      return (
        d.toLocaleDateString('es-MX', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }) + ' hrs'
      );
    }

    const d = new Date(parsedDate.year, parsedDate.month - 1, parsedDate.day);
    return d.toLocaleDateString('es-MX', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  });

  writeValue(value: string | null | undefined): void {
    const parts = splitIsoToMxDisplay(value);
    this.dateText.set(parts.dateText);
    this.nativeIsoDate.set(parts.isoDate);
    if (this.includeTime()) {
      this.timeText.set(parts.timeText || (parts.dateText ? this.defaultTime() : ''));
    } else {
      this.timeText.set('');
    }
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  registerOnValidatorChange(fn: () => void): void {
    this.onValidatorChange = fn;
  }

  validate(_control?: AbstractControl): ValidationErrors | null {
    void _control;
    const rawDate = this.dateText().trim();
    const rawTime = this.timeText().trim();

    if (!rawDate && !rawTime) {
      return null;
    }

    if (!parseMxDateString(rawDate)) {
      return { invalidMxDate: true };
    }

    if (this.includeTime() && !parseTime24String(rawTime)) {
      return { invalidTime24: true };
    }

    return null;
  }

  openCalendarPicker(): void {
    const el = this.nativeDatePicker()?.nativeElement;
    if (!el || this.disabled()) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // Fallback below for browsers that disallow programmatic showPicker
      }
    }
    el.focus();
    el.click();
  }

  onNativeDatePicked(event: Event): void {
    const iso = (event.target as HTMLInputElement).value;
    if (!iso) {
      this.dateText.set('');
      this.nativeIsoDate.set('');
      this.emitValue();
      return;
    }

    const parts = splitIsoToMxDisplay(iso);
    this.dateText.set(parts.dateText);
    this.nativeIsoDate.set(parts.isoDate);
    if (this.includeTime() && !this.timeText().trim()) {
      this.timeText.set(this.defaultTime());
    }
    this.emitValue();
  }

  onDateTextInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const formatted = formatMxDateKeystroke(inputEl.value, this.dateText());
    inputEl.value = formatted;
    this.dateText.set(formatted);

    const parsed = parseMxDateString(formatted);
    if (parsed) {
      const pad = (n: number) => String(n).padStart(2, '0');
      this.nativeIsoDate.set(`${parsed.year}-${pad(parsed.month)}-${pad(parsed.day)}`);
      if (this.includeTime() && !this.timeText().trim()) {
        this.timeText.set(this.defaultTime());
      }
    } else {
      this.nativeIsoDate.set('');
    }

    this.emitValue();
  }

  onTimeTextInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const formatted = formatTime24Keystroke(inputEl.value, this.timeText());
    inputEl.value = formatted;
    this.timeText.set(formatted);
    this.emitValue();
  }

  onFieldBlur(): void {
    this.touched.set(true);
    this.onTouched();
    this.onValidatorChange();
  }

  private emitValue(): void {
    const rawDate = this.dateText().trim();
    const rawTime = this.timeText().trim();

    if (!rawDate && !rawTime) {
      this.onChange('');
      this.onValidatorChange();
      return;
    }

    const parsedDate = parseMxDateString(rawDate);
    if (!parsedDate) {
      this.onChange('');
      this.onValidatorChange();
      return;
    }

    const pad = (n: number) => String(n).padStart(2, '0');
    const isoDate = `${parsedDate.year}-${pad(parsedDate.month)}-${pad(parsedDate.day)}`;

    if (!this.includeTime()) {
      this.onChange(isoDate);
      this.onValidatorChange();
      return;
    }

    const parsedTime = parseTime24String(rawTime);
    if (!parsedTime) {
      this.onChange('');
      this.onValidatorChange();
      return;
    }

    this.onChange(`${isoDate}T${pad(parsedTime.hours)}:${pad(parsedTime.minutes)}`);
    this.onValidatorChange();
  }
}
