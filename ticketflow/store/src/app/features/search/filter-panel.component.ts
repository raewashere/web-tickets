import {
  Component,
  DestroyRef,
  OnInit,
  OnChanges,
  SimpleChanges,
  inject,
  input,
  output
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DateTimeInputComponent } from '@ticketflow/shared-ui';
import type { EventType } from '@ticketflow/models';
import type { SearchFilterParams } from './search.service';

@Component({
  selector: 'store-filter-panel',
  standalone: true,
  imports: [FormsModule, DateTimeInputComponent, NgClass],
  template: `
    <div class="flex flex-col gap-gutter-lg p-5 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface">
      <div class="flex items-center justify-between pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <h3 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
          <i class="fa-solid fa-sliders text-light-primary dark:text-dark-primary" aria-hidden="true"></i> Filtros
        </h3>
    
        <button
          type="button"
          (click)="clearFilters()"
          class="font-label text-label-sm text-light-error dark:text-dark-error hover:underline font-semibold"
          >
          Limpiar Todo
        </button>
      </div>
    
      <!-- Categories / Event Types -->
      <div class="space-y-3" role="radiogroup" aria-labelledby="filterCategoryHeading">
        <span id="filterCategoryHeading" class="block font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Categoría / Género
        </span>
        <div class="space-y-1 max-h-48 overflow-y-auto pr-1">
          <label
            class="flex items-center gap-2.5 p-2 rounded-md hover:bg-light-surface-variant/60 dark:hover:bg-dark-surface-variant/50 cursor-pointer transition-colors font-body text-body-sm select-none"
            [ngClass]="!selectedTypeId ? 'font-semibold text-light-primary dark:text-dark-primary bg-light-primary-container/50 dark:bg-dark-primary-container/40' : 'text-light-on-surface dark:text-dark-on-surface'"
            >
            <input
              type="radio"
              name="eventCategory"
              [value]="null"
              [(ngModel)]="selectedTypeId"
              (ngModelChange)="onFilterChange()"
              class="w-4 h-4 accent-light-primary dark:accent-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary border-light-outline-variant dark:border-dark-outline-variant"
              />
            <span>Todas las categorías</span>
          </label>
    
          @for (cat of eventTypes(); track cat) {
            <label
              class="flex items-center gap-2.5 p-2 rounded-md hover:bg-light-surface-variant/60 dark:hover:bg-dark-surface-variant/50 cursor-pointer transition-colors font-body text-body-sm select-none"
              [ngClass]="selectedTypeId === cat.id ? 'font-semibold text-light-primary dark:text-dark-primary bg-light-primary-container/50 dark:bg-dark-primary-container/40' : 'text-light-on-surface dark:text-dark-on-surface'"
              >
              <input
                type="radio"
                name="eventCategory"
                [value]="cat.id"
                [(ngModel)]="selectedTypeId"
                (ngModelChange)="onFilterChange()"
                class="w-4 h-4 accent-light-primary dark:accent-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary border-light-outline-variant dark:border-dark-outline-variant"
                />
              <span>{{ cat.name }}</span>
            </label>
          }
        </div>
      </div>
    
      <!-- Date Range Filter -->
      <div class="space-y-3 pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <span class="block font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Rango de Fechas
        </span>
    
        <div class="space-y-2.5">
          <div>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block mb-1">A partir de (dd/MM/aaaa):</span>
            <tf-date-time-input [(ngModel)]="dateFrom"
              (ngModelChange)="onFilterChange()"
              [includeTime]="false"
              ariaLabel="Fecha desde en formato dd/MM/aaaa"
             />
          </div>
    
          <div>
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block mb-1">Hasta (dd/MM/aaaa):</span>
            <tf-date-time-input [(ngModel)]="dateTo"
              (ngModelChange)="onFilterChange()"
              [includeTime]="false"
              ariaLabel="Fecha hasta en formato dd/MM/aaaa"
             />
          </div>
        </div>
      </div>
    
      <!-- Sort Options -->
      <div class="space-y-3 pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <label for="filterSortSelect" class="block font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Ordenar Por
        </label>
    
        <select
          id="filterSortSelect"
          [(ngModel)]="sort"
          (ngModelChange)="onFilterChange()"
          class="w-full px-3 py-2 rounded-md bg-light-surface-variant text-light-on-surface placeholder:text-light-outline border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-outline dark:border-dark-outline-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary font-body text-body-sm transition-colors duration-state-change"
          >
          <option value="date_asc">Próxima Fecha (Más cercana)</option>
          <option value="date_desc">Fecha más lejana</option>
          <option value="name_asc">Nombre del Show (A-Z)</option>
        </select>
      </div>
    </div>
    `,
})
export class FilterPanelComponent implements OnInit, OnChanges {
  readonly eventTypes = input<EventType[]>([]);
  readonly initialParams = input<SearchFilterParams>();

  readonly filtersChange = output<Partial<SearchFilterParams>>();

  selectedTypeId: string | null = null;
  dateFrom = '';
  dateTo = '';
  sort: 'date_asc' | 'date_desc' | 'name_asc' = 'date_asc';

  private readonly destroyRef = inject(DestroyRef);
  private readonly filterChanges$ = new Subject<Partial<SearchFilterParams>>();

  ngOnInit(): void {
    this.syncInitialParams();
    this.filterChanges$
      .pipe(
        debounceTime(300),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((payload) => this.filtersChange.emit(payload));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['initialParams']) {
      this.syncInitialParams();
    }
  }

  private syncInitialParams(): void {
    const initialParams = this.initialParams();
    if (!initialParams) return;
    this.selectedTypeId = initialParams.eventTypeId || null;
    this.dateFrom = initialParams.dateFrom || '';
    this.dateTo = initialParams.dateTo || '';
    this.sort = initialParams.sort || 'date_asc';
  }

  onFilterChange(): void {
    this.filterChanges$.next({
      eventTypeId: this.selectedTypeId || undefined,
      dateFrom: this.dateFrom || undefined,
      dateTo: this.dateTo || undefined,
      sort: this.sort,
    });
  }

  clearFilters(): void {
    this.selectedTypeId = null;
    this.dateFrom = '';
    this.dateTo = '';
    this.sort = 'date_asc';
    this.filtersChange.emit({
      eventTypeId: undefined,
      dateFrom: undefined,
      dateTo: undefined,
      sort: this.sort,
    });
  }
}
