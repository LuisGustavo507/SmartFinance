import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterLink } from '@angular/router';
import { By } from '@angular/platform-browser';
import { AnnualOverview, CardPurchase, Entry, Wallet } from './api';
import { FinanceStore } from './finance-store';
import { HomePage } from './pages/home-page';

const wallet = (id: number, name: string): Wallet => ({
  id, ownerUserId: 1, name, type: 'CONTA_CORRENTE', institutionName: null,
  initialBalance: 0, initialBalanceDate: '2026-01-01', active: true, estimatedBalance: 0
});

const entry = (changes: Partial<Entry>): Entry => ({
  id: 1, ownerUserId: 1, walletId: 1, categoryId: 1, kind: 'DESPESA',
  description: 'Compra', amount: 50, occurredOn: '2026-11-05', expectedOn: null,
  referenceMonth: '2026-11-01', status: 'EFETIVADO', createdAt: '2026-11-05T12:00:00Z',
  effectiveAt: '2026-11-05T12:00:00Z', entityId: null, entityName: null,
  seriesId: null, occurrenceNumber: null, totalOccurrences: null, necessity: 'NECESSARIA',
  ...changes
});

const overview = (year: number, income: number[], expenses: number[]): AnnualOverview => ({
  year, categories: [], incomeTotals: income, expenseTotals: expenses,
  results: income.map((value, index) => value - expenses[index])
});

const cardPurchase: CardPurchase = {
  id: 15, ownerUserId: 1, cardId: 7, categoryId: 1, entityId: null,
  description: 'Compra no crédito', totalAmount: 120, purchasedOn: '2026-11-22',
  installmentCount: 2, necessity: 'NEUTRA', status: 'ATIVA', installments: [{
    id: 1, purchaseId: 15, statementId: 3, number: 1, amount: 60, status: 'ATIVA',
    description: 'Compra no crédito', categoryId: 1, categoryName: 'Mercado',
    entityId: null, entityName: null, statementDueDate: '2026-12-05',
    statementReferenceMonth: '2026-12', statementStatus: 'ABERTA'
  }]
};

describe('HomePage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
  });

  it('shows recent wallet entries and card purchases without editing in the home', async () => {
    const fixture = TestBed.createComponent(HomePage);
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(FinanceStore);
    store.homeMonth = '2026-11';
    store.selectedMonth = '2026-11';
    store.wallets.set([wallet(1, 'Conta principal')]);
    store.cards.set([{ id: 7, ownerUserId: 1, name: 'Cartão Gold', institutionName: null,
      closingDay: 28, dueDay: 5, creditLimit: null, defaultPaymentWalletId: null, active: true }]);
    fixture.detectChanges();

    http.expectOne('/api/entries/recent').flush([
      entry({ id: 11, description: 'Mercado', amount: 50, occurredOn: '2026-11-20',
        entityId: 4, entityName: 'Mercado Central' }),
      entry({ id: 10, description: 'Salário', amount: 3000, kind: 'RECEITA',
        occurredOn: '2026-11-05', necessity: null })
    ]);
    http.expectOne('/api/card-purchases/recent').flush([cardPurchase]);
    http.expectOne(request => request.url === '/api/annual-overview'
      && request.params.get('year') === '2026').flush(overview(2026,
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3000, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50, 0]));
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const newEntryLink = fixture.debugElement.query(By.css('p-button[label="Novo lançamento"]'))
      .injector.get(RouterLink);
    expect(TestBed.inject(Router).serializeUrl(newEntryLink.urlTree!))
      .toBe('/lancamentos?novo=carteira');
    expect(page.textContent).toContain('Resumo de novembro de 2026');
    expect(page.querySelector('.summary-list')?.textContent).toMatch(/R\$\s3\.000,00/);
    expect(page.querySelector('.summary-list')?.textContent).toMatch(/R\$\s50,00/);
    expect(page.querySelector('.summary-list .total')?.textContent).toMatch(/R\$\s2\.950,00/);

    const rows = [...page.querySelectorAll('.recent-list li')];
    const list = page.querySelector('.recent-list') as HTMLElement;
    expect(list.classList.contains('scroll-area')).toBe(true);
    expect(list.tabIndex).toBe(0);
    expect(list.getAttribute('aria-label')).toBe('Últimos lançamentos');
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('Compra no crédito');
    expect(rows[0].textContent).toContain('Cartão: Cartão Gold · Sem entidade');
    expect(rows[0].textContent).toContain('22/11/2026');
    expect(rows[0].textContent).toMatch(/R\$\s120,00/);
    expect(rows[1].textContent).toContain('Mercado');
    expect(rows[1].textContent).toContain('Conta principal · Mercado Central');
    expect(rows[2].textContent).toContain('Salário');
    expect(page.querySelector('.recent-list button')).toBeNull();
    expect(page.textContent).not.toContain('Mesmo critério da Relação Anual');

    expect(page.textContent).not.toContain('Saldo estimado total');
    expect(page.textContent).not.toContain('Resultado projetado');
    expect(page.textContent).not.toContain('Previsto / a pagar');
    expect(page.textContent).not.toContain('Atalhos');
    http.verify();
  });

  it('changes only the home month when navigating the summary', async () => {
    const fixture = TestBed.createComponent(HomePage);
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(FinanceStore);
    store.homeMonth = '2026-11';
    store.selectedMonth = '2026-11';
    fixture.detectChanges();
    http.expectOne('/api/entries/recent').flush([]);
    http.expectOne('/api/card-purchases/recent').flush([]);
    http.expectOne(request => request.url === '/api/annual-overview')
      .flush(overview(2026, Array(12).fill(0), Array(12).fill(0)));
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();

    (fixture.nativeElement.querySelector(
      '.month-panel button[aria-label^="Mês seguinte"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.homeMonth).toBe('2026-12');
    expect(store.selectedMonth).toBe('2026-11');

    http.expectOne('/api/entries/recent').flush([]);
    http.expectOne('/api/card-purchases/recent').flush([]);
    http.expectOne(request => request.url === '/api/annual-overview'
      && request.params.get('year') === '2026')
      .flush(overview(2026, Array(12).fill(0), Array(12).fill(0)));
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Resumo de dezembro de 2026');
    http.verify();
  });

  it('limits the combined list to ten and shows purchases even without wallet entries', () => {
    const fixture = TestBed.createComponent(HomePage);
    const store = TestBed.inject(FinanceStore);
    store.recentEntries.set([]);
    store.recentCardPurchases.set(Array.from({ length: 10 }, (_, index) => ({
      ...cardPurchase, id: index + 1, description: `Compra ${index + 1}`,
      purchasedOn: `2026-11-${String(index + 1).padStart(2, '0')}`
    })));
    expect(fixture.componentInstance.recentMovements()).toHaveLength(10);
    store.recentEntries.set([entry({ id: 42, occurredOn: '2026-12-01' })]);
    expect(fixture.componentInstance.recentMovements()).toHaveLength(10);
    expect(fixture.componentInstance.recentMovements()[0].id).toBe(42);
    expect(fixture.componentInstance.recentMovements().some(item => item.id === 1)).toBe(false);
  });

  it('offers retry after a failure', async () => {
    const fixture = TestBed.createComponent(HomePage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/entries/recent').flush([]);
    http.expectOne('/api/card-purchases/recent')
      .flush(null, { status: 500, statusText: 'Server Error' });
    http.expectOne(request => request.url === '/api/annual-overview')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button')) as HTMLButtonElement[];
    const retry = buttons.find(button => button.textContent?.includes('Tentar novamente'))!;
    retry.click();
    const year = Number(fixture.componentInstance.store.homeMonth.slice(0, 4));
    http.expectOne('/api/entries/recent').flush([]);
    http.expectOne('/api/card-purchases/recent').flush([]);
    http.expectOne(request => request.url === '/api/annual-overview'
      && request.params.get('year') === String(year))
      .flush(overview(year, Array(12).fill(0), Array(12).fill(0)));
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhum lançamento ou compra no cartão');
    const emptyLink = fixture.debugElement.query(By.css('p-button[label="Registrar o primeiro"]'))
      .injector.get(RouterLink);
    expect(TestBed.inject(Router).serializeUrl(emptyLink.urlTree!))
      .toBe('/lancamentos?novo=carteira');
    http.verify();
  });
});
