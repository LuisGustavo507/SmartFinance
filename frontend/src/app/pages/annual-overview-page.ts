import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { Api, AnnualCategoryItem, AnnualOverview } from '../api';
import { FinanceStore } from '../finance-store';
import { money } from '../format';

interface AnnualDetailRow {
  key: string;
  description: string;
  amounts: (number | null)[];
  counts: number[];
}

@Component({
  selector: 'app-annual-overview-page',
  imports: [ButtonModule],
  templateUrl: './annual-overview-page.html',
  styleUrl: './annual-overview-page.css'
})
export class AnnualOverviewPage implements OnInit {
  private readonly monthStorageKey = 'smartfinance.annual-overview.months';
  private readonly api = inject(Api);
  private readonly store = inject(FinanceStore);
  readonly year = signal(Number(this.store.currentBusinessDate().slice(0, 4)));
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly overview = signal<AnnualOverview | null>(null);
  readonly income = computed(() => this.overview()?.categories.filter(row => row.kind === 'RECEITA') ?? []);
  readonly expenses = computed(() => this.overview()?.categories.filter(row => row.kind === 'DESPESA') ?? []);
  readonly money = money;
  readonly months = Array.from({ length: 12 }, (_, index) =>
    new Date(Date.UTC(2024, index, 1)).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' }));
  readonly selectedMonths = signal<number[] | null>(this.restoreMonths());
  readonly visibleMonths = computed(() => this.months
    .map((label, index) => ({ label, index }))
    .filter(month => this.selectedMonths()?.includes(month.index) ?? true));
  readonly monthSelectionLabel = computed(() => {
    const selected = this.selectedMonths();
    if (selected === null) return 'Todos';
    if (selected.length === 1) return this.months[selected[0]];
    return `${selected.length} meses`;
  });
  readonly visibleIncome = computed(() => this.income()
    .filter(row => this.visibleMonths().some(month => row.months[month.index] !== 0)));
  readonly visibleExpenses = computed(() => this.expenses()
    .filter(row => this.visibleMonths().some(month => row.months[month.index] !== 0)));
  readonly tableMinWidth = computed(() => 220 + this.visibleMonths().length * 112);
  readonly tableMaxWidth = computed(() => 220 + this.visibleMonths().length * 135);
  readonly horizontalOffset = signal(0);
  readonly expandedCategory = signal<number | null>(null);
  readonly items = signal<AnnualCategoryItem[]>([]);
  readonly itemsLoading = signal(false);
  readonly itemsFailed = signal(false);
  readonly visibleItems = computed(() => {
    const groups = new Map<string, AnnualDetailRow>();
    for (const item of this.items()) {
      if (!this.visibleMonths().some(month => month.index === item.month - 1)) continue;
      const key = item.seriesId != null && item.source !== 'PARCELA'
        ? `${item.source}-series-${item.seriesId}-${item.description}`
        : `${item.source}-item-${item.id}`;
      let row = groups.get(key);
      if (!row) {
        row = { key, description: item.description, amounts: Array(12).fill(null),
          counts: Array(12).fill(0) };
        groups.set(key, row);
      }
      const month = item.month - 1;
      row.amounts[month] = (Math.round((row.amounts[month] ?? 0) * 100)
        + Math.round(item.amount * 100)) / 100;
      row.counts[month]++;
    }
    return [...groups.values()];
  });
  private readonly annualScroll = viewChild<ElementRef<HTMLElement>>('annualScroll');
  private requestId = 0;
  private itemsRequestId = 0;

  ngOnInit(): void {
    void this.load();
  }

  changeYear(delta: -1 | 1): void {
    const next = this.year() + delta;
    if (next < 1 || next > 9998) return;
    this.year.set(next);
    this.closeCategory();
    void this.load();
  }

  toggleCategory(categoryId: number): void {
    if (this.expandedCategory() === categoryId) {
      this.closeCategory();
      return;
    }
    this.closeCategory();
    this.expandedCategory.set(categoryId);
    void this.loadItems(categoryId);
  }

  private closeCategory(): void {
    ++this.itemsRequestId;
    this.expandedCategory.set(null);
    this.items.set([]);
    this.itemsLoading.set(false);
    this.itemsFailed.set(false);
  }

  async loadItems(categoryId: number): Promise<void> {
    const request = ++this.itemsRequestId;
    const year = this.year();
    this.itemsLoading.set(true);
    this.itemsFailed.set(false);
    try {
      const items = await firstValueFrom(this.api.annualCategoryItems(year, categoryId));
      if (request === this.itemsRequestId) this.items.set(items);
    } catch {
      if (request === this.itemsRequestId) this.itemsFailed.set(true);
    } finally {
      if (request === this.itemsRequestId) this.itemsLoading.set(false);
    }
  }

  onHorizontalScroll(event: Event): void {
    this.horizontalOffset.set((event.target as HTMLElement).scrollLeft);
  }

  showAllMonths(): void {
    this.selectedMonths.set(null);
    this.rememberMonths();
    this.resetHorizontalScroll();
  }

  toggleMonth(index: number): void {
    const current = this.selectedMonths();
    if (current === null) {
      this.selectedMonths.set([index]);
    } else if (current.includes(index)) {
      this.selectedMonths.set(current.length === 1 ? null : current.filter(month => month !== index));
    } else {
      this.selectedMonths.set([...current, index].sort((a, b) => a - b));
    }
    this.rememberMonths();
    this.resetHorizontalScroll();
  }

  private restoreMonths(): number[] | null {
    try {
      const saved = localStorage.getItem(this.monthStorageKey);
      if (saved === null) return null;
      const months: unknown = JSON.parse(saved);
      if (!Array.isArray(months) || months.length < 1 || months.length > 12
        || months.some(month => !Number.isInteger(month) || month < 0 || month > 11)
        || new Set(months).size !== months.length) return null;
      return (months as number[]).sort((a, b) => a - b);
    } catch {
      return null;
    }
  }

  private rememberMonths(): void {
    try {
      const months = this.selectedMonths();
      if (months === null) localStorage.removeItem(this.monthStorageKey);
      else localStorage.setItem(this.monthStorageKey, JSON.stringify(months));
    } catch {
      // A private browser or disabled storage must not block the filter.
    }
  }

  private resetHorizontalScroll(): void {
    const scroll = this.annualScroll();
    if (scroll) scroll.nativeElement.scrollLeft = 0;
    this.horizontalOffset.set(0);
  }

  async load(): Promise<void> {
    const request = ++this.requestId;
    this.closeCategory();
    const year = this.year();
    this.horizontalOffset.set(0);
    this.overview.set(null);
    this.loading.set(true);
    this.failed.set(false);
    try {
      const overview = await firstValueFrom(this.api.annualOverview(year));
      if (request === this.requestId) this.overview.set(overview);
    } catch {
      if (request === this.requestId) this.failed.set(true);
    } finally {
      if (request === this.requestId) this.loading.set(false);
    }
  }
}
