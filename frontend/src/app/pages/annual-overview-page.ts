import { Component, computed, inject, OnInit, signal } from '@angular/core';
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
  readonly horizontalOffset = signal(0);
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
