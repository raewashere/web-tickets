import { Component, forwardRef, input } from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule,
} from '@angular/forms';


@Component({
  selector: 'tf-input',
  standalone: true,
  imports: [ReactiveFormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => InputComponent),
      multi: true,
    },
  ],
  template: `
    <div class="flex flex-col gap-1">
      @if (label(); as labelText) {
        <label [for]="inputId()" class="text-sm font-semibold text-on-surface">
          {{ labelText }}
          @if (required()) {
            <span class="text-error ml-0.5">*</span>
          }
        </label>
      }
      <input
        [id]="inputId()"
        [type]="type()"
        [placeholder]="placeholder()"
        [disabled]="isDisabled"
        [value]="value"
        [class]="inputClasses"
        (input)="onInput($event)"
        (blur)="onTouched()"
        />
      @if (hint() && !error()) {
        <p class="text-xs text-on-surface-variant">{{ hint() }}</p>
      }
      @if (error(); as errorText) {
        <p class="text-xs text-error font-medium">{{ errorText }}</p>
      }
    </div>
    `,
})
export class InputComponent implements ControlValueAccessor {
  readonly label = input<string>();
  readonly placeholder = input('');
  readonly type = input('text');
  readonly hint = input<string>();
  readonly error = input<string>();
  readonly required = input(false);
  readonly inputId = input(`tf-input-${Math.random().toString(36).slice(2)}`);

  value = '';
  isDisabled = false;
  onChange: (value: string) => void = () => undefined;
  onTouched: () => void = () => undefined;

  get inputClasses(): string {
    const base =
      'w-full rounded-xl border px-3.5 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant/50 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50 disabled:cursor-not-allowed bg-surface';
    return this.error()
      ? `${base} border-error focus:border-error focus:ring-error/20`
      : `${base} border-outline/50 focus:border-primary`;
  }

  onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.value = target.value;
    this.onChange(this.value);
  }

  writeValue(value: string): void {
    this.value = value ?? '';
  }
  registerOnChange(fn: (v: string) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(isDisabled: boolean): void {
    this.isDisabled = isDisabled;
  }
}
