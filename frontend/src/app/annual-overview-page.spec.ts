import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AnnualOverviewPage } from './pages/annual-overview-page';

describe('AnnualOverviewPage', () => {
  const monthsKey = 'smartfinance.annual-overview.months';

  beforeEach(async () => {
    localStorage.removeItem(monthsKey);
    await TestBed.configureTestingModule({
      imports: [AnnualOverviewPage],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
  });

  afterEach(() => localStorage.removeItem(monthsKey));

  it('shows loading, grouped amounts and the selected year including zero months', async () => {
    const fixture = TestBed.createComponent(AnnualOverviewPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    const year = page.year();
    expect(fixture.nativeElement.textContent).toContain(`Carregando relação de ${year}`);
    http.expectOne(request => request.url === '/api/annual-overview'
      && request.params.get('year') === String(year)).flush({
      year,
      categories: [
        { categoryId: 1, categoryName: 'Salário', kind: 'RECEITA', months: [3000, ...Array(11).fill(0)] },
        { categoryId: 2, categoryName: 'Mercado', kind: 'DESPESA', months: [50, ...Array(11).fill(0)] }
      ],
      incomeTotals: [3000, ...Array(11).fill(0)],
      expenseTotals: [50, ...Array(11).fill(0)],
      results: [2950, ...Array(11).fill(0)]
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const tables = element.querySelectorAll('table');
    expect(tables).toHaveLength(5);
    for (const table of tables) {
      expect(table.querySelectorAll('thead th')).toHaveLength(13);
    }
    expect(element.querySelector('.annual-income-rows')?.textContent).toContain('Salário');
    expect(element.querySelector('.annual-expense-rows')?.textContent).toContain('Mercado');
    expect(element.querySelector('.annual-note')?.textContent)
      .toContain('Contas a pagar quitadas entram no mês do pagamento');
    expect(element.querySelector('.annual-bottom')?.textContent).toMatch(/R\$\s2\.950,00/);
    expect(element.querySelector('.annual-income-rows')?.textContent).toMatch(/R\$\s0,00/);
    expect(element.querySelectorAll('.section-heading')).toHaveLength(2);
    const scroll = element.querySelector('.annual-scroll') as HTMLElement;
    scroll.scrollLeft = 340;
    scroll.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(page.horizontalOffset()).toBe(340);
    expect(element.querySelector('.annual-grid')?.getAttribute('style')).toContain('340px');

    (fixture.nativeElement.querySelector('button[aria-label^="Ano anterior"]') as HTMLButtonElement)
      .click();
    fixture.detectChanges();
    expect(page.year()).toBe(year - 1);
    expect(page.horizontalOffset()).toBe(0);
    expect(fixture.nativeElement.textContent).toContain(`Carregando relação de ${year - 1}`);
    http.expectOne(request => request.params.get('year') === String(year - 1))
      .flush({ year: year - 1, categories: [], incomeTotals: Array(12).fill(0),
        expenseTotals: Array(12).fill(0), results: Array(12).fill(0) });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(`Nenhuma receita ou despesa registrada em ${year - 1}`);
    http.verify();
  });

  it('offers retry after a failure', async () => {
    const fixture = TestBed.createComponent(AnnualOverviewPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(request => request.url === '/api/annual-overview')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('Não foi possível carregar');
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    retry.find(button => button.textContent?.includes('Tentar novamente'))!.click();
    http.expectOne(request => request.url === '/api/annual-overview')
      .flush({ year: fixture.componentInstance.year(), categories: [],
        incomeTotals: Array(12).fill(0), expenseTotals: Array(12).fill(0), results: Array(12).fill(0) });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhuma receita ou despesa registrada');
    http.verify();
  });

  it('expands individual items, retries errors and closes on a second click or year change', async () => {
    const fixture = TestBed.createComponent(AnnualOverviewPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const year = fixture.componentInstance.year();
    http.expectOne('/api/annual-overview?year=' + year).flush({
      year, categories: [
        { categoryId: 1, categoryName: 'Salário', kind: 'RECEITA', months: [100, ...Array(11).fill(0)] },
        { categoryId: 2, categoryName: 'Água', kind: 'DESPESA', months: [50, 30, ...Array(10).fill(0)] }
      ], incomeTotals: [100, ...Array(11).fill(0)],
      expenseTotals: [50, 30, ...Array(10).fill(0)],
      results: [50, -30, ...Array(10).fill(0)]
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const expense = () => element.querySelector('.annual-expense-rows .category-toggle') as HTMLButtonElement;
    expense().click();
    fixture.detectChanges();
    expect(expense().getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('.annual-expense-rows [role="status"]')?.textContent).toContain('Carregando');
    http.expectOne('/api/annual-overview/categories/2/items?year=' + year)
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('.annual-expense-rows [role="alert"]')?.textContent).toContain('Não foi possível');
    (element.querySelector('.detail-message button') as HTMLButtonElement).click();
    http.expectOne('/api/annual-overview/categories/2/items?year=' + year).flush([
      { source: 'LANCAMENTO', id: 1, description: 'Água janeiro', month: 1, amount: 50 },
      { source: 'CONTA_PAGAR', id: 1, description: 'Companhia de água', month: 2, amount: 30 }
    ]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelectorAll('.annual-expense-rows .detail-row')).toHaveLength(2);
    expect(element.querySelectorAll('.annual-expense-rows .detail-row')[0].querySelectorAll('td')[0].textContent)
      .toMatch(/R\$\s50,00/);
    expect(element.querySelectorAll('.annual-expense-rows .detail-row')[1].querySelectorAll('td')[0].textContent)
      .toBe('');
    expect(element.querySelector('.annual-expense-rows')?.textContent).toContain('Companhia de água');
    fixture.componentInstance.toggleMonth(0);
    fixture.detectChanges();
    expect(element.querySelectorAll('.annual-expense-rows .detail-row')).toHaveLength(1);
    expect(element.querySelector('.annual-expense-rows .detail-row')?.textContent).not.toContain('Companhia de água');
    expense().click();
    fixture.detectChanges();
    expect(expense().getAttribute('aria-expanded')).toBe('false');
    expect(element.querySelectorAll('.detail-row')).toHaveLength(0);
    expense().click();
    http.expectOne('/api/annual-overview/categories/2/items?year=' + year).flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('.detail-message')?.textContent).toContain('Nenhum item');
    (element.querySelector('button[aria-label^="Ano anterior"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.expandedCategory()).toBeNull();
    http.expectOne('/api/annual-overview?year=' + (year - 1)).flush({
      year: year - 1, categories: [], incomeTotals: Array(12).fill(0),
      expenseTotals: Array(12).fill(0), results: Array(12).fill(0)
    });
    await fixture.whenStable();
    http.verify();
  });

  it('ignores an obsolete detail response after another category is opened', async () => {
    const fixture = TestBed.createComponent(AnnualOverviewPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const year = fixture.componentInstance.year();
    http.expectOne('/api/annual-overview?year=' + year).flush({
      year, categories: [
        { categoryId: 1, categoryName: 'Salário', kind: 'RECEITA', months: [100, ...Array(11).fill(0)] },
        { categoryId: 2, categoryName: 'Água', kind: 'DESPESA', months: [50, ...Array(11).fill(0)] }
      ], incomeTotals: [100, ...Array(11).fill(0)],
      expenseTotals: [50, ...Array(11).fill(0)], results: [50, ...Array(11).fill(0)]
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.annual-income-rows .category-toggle') as HTMLButtonElement).click();
    const stale = http.expectOne('/api/annual-overview/categories/1/items?year=' + year);
    (element.querySelector('.annual-expense-rows .category-toggle') as HTMLButtonElement).click();
    const current = http.expectOne('/api/annual-overview/categories/2/items?year=' + year);
    stale.flush([{ source: 'LANCAMENTO', id: 1, description: 'Resposta antiga', month: 1, amount: 100 }]);
    current.flush([{ source: 'LANCAMENTO', id: 2, description: 'Resposta atual', month: 1, amount: 50 }]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('.annual-expense-rows')?.textContent).toContain('Resposta atual');
    expect(element.textContent).not.toContain('Resposta antiga');
    expect(fixture.componentInstance.expandedCategory()).toBe(2);
    http.verify();
  });

  it('aligns explicit series across months without merging unrelated items or hiding same-month payments', async () => {
    const fixture = TestBed.createComponent(AnnualOverviewPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const year = fixture.componentInstance.year();
    http.expectOne('/api/annual-overview?year=' + year).flush({
      year, categories: [{ categoryId: 2, categoryName: 'Energia elétrica', kind: 'DESPESA',
        months: [120, 380.02, 75, ...Array(9).fill(0)] }],
      incomeTotals: Array(12).fill(0), expenseTotals: [120, 380.02, 75, ...Array(9).fill(0)],
      results: [-120, -380.02, -75, ...Array(9).fill(0)]
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.annual-expense-rows .category-toggle') as HTMLButtonElement).click();
    http.expectOne('/api/annual-overview/categories/2/items?year=' + year).flush([
      { source: 'LANCAMENTO', id: 1, seriesId: 7, description: 'Conta de Luz', month: 1, amount: 100 },
      { source: 'LANCAMENTO', id: 2, seriesId: 7, description: 'Conta de Luz', month: 2, amount: 110 },
      { source: 'LANCAMENTO', id: 3, seriesId: 8, description: 'Conta de Luz', month: 1, amount: 20 },
      { source: 'LANCAMENTO', id: 4, seriesId: null, description: 'Conta de Luz', month: 2, amount: 10 },
      { source: 'LANCAMENTO', id: 5, seriesId: null, description: 'Conta de Luz', month: 2, amount: 10 },
      { source: 'PARCELA', id: 6, seriesId: null, description: 'Conta de Luz', month: 2, amount: 10 },
      { source: 'CONTA_PAGAR', id: 7, seriesId: 11, description: 'Aluguel', month: 2, amount: 100.01 },
      { source: 'CONTA_PAGAR', id: 8, seriesId: 11, description: 'Aluguel', month: 2, amount: 100.01 },
      { source: 'CONTA_PAGAR', id: 9, seriesId: 11, description: 'Aluguel', month: 3, amount: 70 },
      { source: 'CONTA_PAGAR', id: 10, seriesId: 11, description: 'Aluguel reajustado', month: 3, amount: 5 },
      { source: 'LANCAMENTO', id: 11, seriesId: 7, description: 'Conta de Luz reajustada', month: 2, amount: 50 }
    ]);
    await fixture.whenStable();
    fixture.detectChanges();
    const rows = () => Array.from(element.querySelectorAll('.annual-expense-rows .detail-row'));
    expect(rows()).toHaveLength(8);
    const firstCells = rows()[0].querySelectorAll('td');
    expect(firstCells[0].textContent).toMatch(/R\$\s100,00/);
    expect(firstCells[1].textContent).toMatch(/R\$\s110,00/);
    expect(firstCells[2].textContent?.trim()).toBe('');
    expect(rows().filter(row => row.querySelector('th')?.textContent === 'Conta de Luz')).toHaveLength(5);
    const rentCells = rows().find(row => row.querySelector('th')?.textContent === 'Aluguel')!.querySelectorAll('td');
    expect(rentCells[1].textContent).toMatch(/R\$\s200,02\s*\(2x\)/);
    expect(rentCells[1].querySelector('.detail-count')?.getAttribute('aria-label')).toBe('2 ocorrências');
    expect(rentCells[2].textContent).toMatch(/R\$\s70,00/);
    expect(element.querySelector('.annual-expense-rows .category-toggle')?.parentElement?.parentElement?.textContent)
      .toMatch(/R\$\s380,02/);
    fixture.componentInstance.toggleMonth(1);
    fixture.detectChanges();
    expect(rows()).toHaveLength(6);
    expect(rows()[0].querySelectorAll('td')).toHaveLength(1);
    expect(rows()[0].querySelector('td')?.textContent).toMatch(/R\$\s110,00/);
    expect(rows().find(row => row.querySelector('th')?.textContent === 'Aluguel')?.textContent)
      .toMatch(/R\$\s200,02\s*\(2x\)/);
    http.verify();
  });

  it('filters one or several nonconsecutive months without refetching or changing the totals', async () => {
    const fixture = TestBed.createComponent(AnnualOverviewPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const year = fixture.componentInstance.year();
    http.expectOne(request => request.url === '/api/annual-overview').flush({
      year,
      categories: [
        { categoryId: 1, categoryName: 'Salário', kind: 'RECEITA', months: [100, ...Array(11).fill(0)] },
        { categoryId: 2, categoryName: 'Mercado', kind: 'DESPESA',
          months: [0, 0, 30, ...Array(9).fill(0)] }
      ],
      incomeTotals: [100, ...Array(11).fill(0)],
      expenseTotals: [0, 0, 30, ...Array(9).fill(0)],
      results: [100, 0, -30, ...Array(9).fill(0)]
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const buttons = () => Array.from(element.querySelectorAll('.annual-month-options button')) as HTMLButtonElement[];
    const month = (name: string) => buttons().find(button => button.textContent?.trim() === name)!;
    (element.querySelector('.annual-month-filter summary') as HTMLElement).click();
    month('janeiro').click();
    fixture.detectChanges();
    expect(element.querySelector('.annual-fixed thead')?.textContent).toContain('janeiro');
    expect(element.querySelector('.annual-fixed thead')?.textContent).not.toContain('março');
    expect(element.querySelector('.annual-income-rows')?.textContent).toContain('Salário');
    expect(element.querySelector('.annual-expense-rows')?.textContent).not.toContain('Mercado');
    expect(element.querySelector('.annual-bottom')?.textContent).toMatch(/R\$\s100,00/);
    expect(month('janeiro').getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem(monthsKey)).toBe('[0]');

    month('março').click();
    fixture.detectChanges();
    expect(element.querySelector('.annual-fixed thead')?.textContent).toContain('março');
    expect(localStorage.getItem(monthsKey)).toBe('[0,2]');
    expect(element.querySelector('.annual-expense-rows')?.textContent).toContain('Mercado');
    expect(element.querySelector('.annual-bottom')?.textContent).toMatch(/-R\$\s30,00/);
    month('janeiro').click();
    fixture.detectChanges();
    expect(element.querySelector('.annual-income-rows')?.textContent).not.toContain('Salário');
    expect(element.querySelector('.annual-fixed thead')?.textContent).not.toContain('janeiro');

    month('fevereiro').click();
    fixture.detectChanges();
    expect(element.querySelector('.annual-fixed thead')?.textContent).toContain('fevereiro');
    expect(element.querySelector('.annual-fixed thead')?.textContent).toContain('março');
    buttons()[0].click();
    fixture.detectChanges();
    expect(localStorage.getItem(monthsKey)).toBeNull();
    expect(element.querySelector('.annual-fixed thead')?.querySelectorAll('th')).toHaveLength(13);
    expect(element.querySelector('.annual-income-rows')?.textContent).toContain('Salário');
    month('janeiro').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedMonths()).toEqual([0]);
    month('janeiro').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedMonths()).toBeNull();
    expect(localStorage.getItem(monthsKey)).toBeNull();
    expect(element.querySelector('.annual-fixed thead')?.querySelectorAll('th')).toHaveLength(13);
    http.expectNone('/api/annual-overview');
    http.verify();
  });

  it('retains the month filter when switching years and shows a distinct empty state', async () => {
    const fixture = TestBed.createComponent(AnnualOverviewPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const year = fixture.componentInstance.year();
    const annual = (income: number) => ({
      year, categories: [{ categoryId: 1, categoryName: 'Salário', kind: 'RECEITA',
        months: [income, ...Array(11).fill(0)] }],
      incomeTotals: [income, ...Array(11).fill(0)], expenseTotals: Array(12).fill(0),
      results: [income, ...Array(11).fill(0)]
    });
    http.expectOne(request => request.url === '/api/annual-overview').flush(annual(100));
    await fixture.whenStable();
    fixture.detectChanges();
    fixture.componentInstance.toggleMonth(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhuma receita ou despesa nos meses selecionados');
    (fixture.nativeElement.querySelector('button[aria-label^="Ano anterior"]') as HTMLButtonElement).click();
    http.expectOne(request => request.params.get('year') === String(year - 1))
      .flush({ ...annual(50), year: year - 1 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedMonths()).toEqual([1]);
    expect(fixture.nativeElement.textContent).toContain('Nenhuma receita ou despesa nos meses selecionados');
    http.verify();
  });

  it('restores selected months after recreating the page and ignores invalid saved values', async () => {
    const http = TestBed.inject(HttpTestingController);
    const first = TestBed.createComponent(AnnualOverviewPage);
    first.detectChanges();
    http.expectOne(request => request.url === '/api/annual-overview').flush({
      year: first.componentInstance.year(), categories: [], incomeTotals: Array(12).fill(0),
      expenseTotals: Array(12).fill(0), results: Array(12).fill(0)
    });
    await first.whenStable();
    first.componentInstance.toggleMonth(11);
    first.componentInstance.toggleMonth(10);
    expect(localStorage.getItem(monthsKey)).toBe('[10,11]');
    first.destroy();

    const restored = TestBed.createComponent(AnnualOverviewPage);
    restored.detectChanges();
    expect(restored.componentInstance.selectedMonths()).toEqual([10, 11]);
    expect(restored.nativeElement.textContent).toContain('Meses: 2 meses');
    http.expectOne(request => request.url === '/api/annual-overview').flush({
      year: restored.componentInstance.year(), categories: [], incomeTotals: Array(12).fill(0),
      expenseTotals: Array(12).fill(0), results: Array(12).fill(0)
    });
    await restored.whenStable();
    restored.destroy();

    for (const invalid of ['[12]', '[1,1]', '[]', 'texto inválido']) {
      localStorage.setItem(monthsKey, invalid);
      const page = TestBed.createComponent(AnnualOverviewPage);
      page.detectChanges();
      expect(page.componentInstance.selectedMonths()).toBeNull();
      http.expectOne(request => request.url === '/api/annual-overview').flush({
        year: page.componentInstance.year(), categories: [], incomeTotals: Array(12).fill(0),
        expenseTotals: Array(12).fill(0), results: Array(12).fill(0)
      });
      await page.whenStable();
      page.destroy();
    }
    http.verify();
  });
});
