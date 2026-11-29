import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { Api, AnnualOverview } from '../api';
import { FinanceStore } from '../finance-store';
import { money } from '../format';

@Component({
  selector: 'app-annual-overview-page',
  imports: [ButtonModule],
  templateUrl: './annual-overview-page.html',
  styleUrl: './annual-overview-page.css'
})
export class AnnualOverviewPage implements OnInit {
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
  readonly selectedMonths = signal<number[] | null>(null);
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
  private readonly annualScroll = viewChild<ElementRef<HTMLElement>>('annualScroll');
  private requestId = 0;

  ngOnInit(): void {
    void this.load();
  }

  changeYear(delta: -1 | 1): void {
    const next = this.year() + delta;
    if (next < 1 || next > 9998) return;
    this.year.set(next);
    void this.load();
  }

  onHorizontalScroll(event: Event): void {
    this.horizontalOffset.set((event.target as HTMLElement).scrollLeft);
  }

  showAllMonths(): void {
    this.selectedMonths.set(null);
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
    this.resetHorizontalScroll();
  }

  private resetHorizontalScroll(): void {
    const scroll = this.annualScroll();
    if (scroll) scroll.nativeElement.scrollLeft = 0;
    this.horizontalOffset.set(0);
  }

  async load(): Promise<void> {
    const request = ++this.requestId;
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
