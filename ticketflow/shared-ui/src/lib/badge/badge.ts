import { Component, input } from '@angular/core';


export type BadgeVariant =
  | 'default'
  | 'primary'
  | 'accent'
  | 'danger'
  | 'success'
  | 'warning';

@Component({
  selector: 'tf-badge',
  standalone: true,
  imports: [],
  template: `
    <span [class]="badgeClasses">
      <ng-content />
    </span>
  `,
})
export class BadgeComponent {
  readonly variant = input<BadgeVariant>('default');

  get badgeClasses(): string {
    const base =
      'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide';
    const variants: Record<BadgeVariant, string> = {
      default: 'bg-surface-variant text-on-surface-variant',
      primary: 'bg-primary-container text-on-primary-container',
      accent: 'bg-tertiary-container text-on-tertiary-container',
      danger: 'bg-error-container text-on-error-container',
      success: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800',
      warning: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
    };
    return `${base} ${variants[this.variant()]}`;
  }
}
