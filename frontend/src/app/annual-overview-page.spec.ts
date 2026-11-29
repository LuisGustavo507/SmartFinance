import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AnnualOverviewPage } from './pages/annual-overview-page';

describe('AnnualOverviewPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnnualOverviewPage],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
  });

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
});
