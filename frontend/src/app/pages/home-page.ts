import { Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { FinanceStore } from '../finance-store';
import { CardPurchase, Entry } from '../api';
import { money, monthLabel, shortDate } from '../format';
import { MonthNavigation } from '../month-navigation';

@Component({
  selector: 'app-home-page',
  imports: [RouterLink, ButtonModule, CardModule, MonthNavigation],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css'
})
export class HomePage implements OnInit {
  readonly store = inject(FinanceStore);
  readonly money = money;
  readonly monthLabel = monthLabel;
  readonly shortDate = shortDate;
  readonly recentMovements = computed(() => {
    const dateOf = (item: Entry | CardPurchase): string =>
      'purchasedOn' in item ? item.purchasedOn : item.occurredOn ?? '';
    return [...this.store.recentEntries(), ...this.store.recentCardPurchases()]
      .sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || b.id - a.id)
      .slice(0, 10);
  });
  readonly monthSummary = computed(() => {
    const overview = this.store.homeOverview();
    if (!overview) return null;
    const index = Number(this.store.homeMonth.slice(5, 7)) - 1;
    return {
      income: overview.incomeTotals[index] ?? 0,
      expenses: overview.expenseTotals[index] ?? 0,
      result: overview.results[index] ?? 0
    };
  });

  ngOnInit(): void {
    void this.store.loadHome();
  }

  changeHomeMonth(month: string): void {
    this.store.homeMonth = month;
    void this.store.loadHome();
  }

  walletName(id: number): string {
    return this.store.wallets().find(wallet => wallet.id === id)?.name ?? `Carteira ${id}`;
  }

  isCardPurchase(item: Entry | CardPurchase): item is CardPurchase {
    return 'purchasedOn' in item;
  }
}
