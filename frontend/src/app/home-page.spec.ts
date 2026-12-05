import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AnnualOverview, Entry, Wallet } from './api';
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

describe('HomePage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
  });

  it('shows the month summary and the ten most recent realized entries', async () => {
    const fixture = TestBed.createComponent(HomePage);
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(FinanceStore);
    store.homeMonth = '2026-11';
    store.selectedMonth = '2026-11';
    store.wallets.set([wallet(1, 'Conta principal')]);
    fixture.detectChanges();

    http.expectOne('/api/entries/recent').flush([
      entry({ id: 11, description: 'Mercado', amount: 50, occurredOn: '2026-11-20',
        entityId: 4, entityName: 'Mercado Central' }),
      entry({ id: 10, description: 'Salário', amount: 3000, kind: 'RECEITA',
        occurredOn: '2026-11-05', necessity: null })
    ]);
    http.expectOne(request => request.url === '/api/annual-overview'
      && request.params.get('year') === '2026').flush(overview(2026,
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3000, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 50, 0]));
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Resumo de novembro de 2026');
    expect(page.querySelector('.summary-list')?.textContent).toMatch(/R\$\s3\.000,00/);
    expect(page.querySelector('.summary-list')?.textContent).toMatch(/R\$\s50,00/);
    expect(page.querySelector('.summary-list .total')?.textContent).toMatch(/R\$\s2\.950,00/);

    const rows = [...page.querySelectorAll('.recent-list li')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Mercado');
    expect(rows[0].textContent).toContain('Conta principal · Mercado Central');
    expect(rows[0].textContent).toContain('20/11/2026');
    expect(rows[1].textContent).toContain('Salário');
    expect(rows[1].textContent).toContain('Conta principal · Sem entidade');
    expect(rows[1].textContent).toContain('05/11/2026');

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
    http.expectOne(request => request.url === '/api/annual-overview'
      && request.params.get('year') === '2026')
      .flush(overview(2026, Array(12).fill(0), Array(12).fill(0)));
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Resumo de dezembro de 2026');
    http.verify();
  });

  it('offers retry after a failure', async () => {
    const fixture = TestBed.createComponent(HomePage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/entries/recent')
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
    http.expectOne(request => request.url === '/api/annual-overview'
      && request.params.get('year') === String(year))
      .flush(overview(year, Array(12).fill(0), Array(12).fill(0)));
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhum lançamento efetivado');
    http.verify();
  });
});
