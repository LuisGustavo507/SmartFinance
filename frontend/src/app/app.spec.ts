import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

const summary = (month: string) => ({
  month, realizedIncome: 1500, realizedExpenses: 400, realizedResult: 1100,
  plannedIncome: 0, plannedExpenses: 200, projectedResult: 900
});

describe('App shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
  });

  it('obtains CSRF and shows login if there is no session', async () => {
    const fixture = TestBed.createComponent(App);
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navigation = router.navigateByUrl('/');
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    http.expectOne('/api/auth/csrf').flush(null);
    await Promise.resolve();
    http.expectOne('/api/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    await navigation;
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Entre na sua conta');
    expect(compiled.querySelector('aside')).toBeNull();
    expect(router.url).toBe('/login');
    http.verify();
  });

  it('shows the lateral menu and the home overview after authentication', async () => {
    const fixture = TestBed.createComponent(App);
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navigation = router.navigateByUrl('/');
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    http.expectOne('/api/auth/csrf').flush(null);
    await Promise.resolve();
    http.expectOne('/api/auth/me').flush({ id: 1, name: 'Ana', email: 'ana@example.test' });
    await Promise.resolve();
    http.expectOne('/api/wallets').flush([
      { id: 3, ownerUserId: 1, name: 'Dinheiro', initialBalance: 100,
        estimatedBalance: 1100, initialBalanceDate: '2026-01-01', active: true, type: 'CARTEIRA_DINHEIRO' as const, institutionName: null }
    ]);
    http.expectOne('/api/categories').flush([]);
    http.expectOne('/api/entities').flush([]);
    http.expectOne(request => request.url === '/api/entries').flush([]);
    http.expectOne(request => request.url === '/api/monthly-summary')
      .flush(summary('2026-11-01'));
    http.expectOne(request => request.url === '/api/transfers').flush([]);
    http.expectOne('/api/cards').flush([]);
    http.expectOne('/api/institutions').flush([]);
    await navigation;
    await new Promise(resolve => setTimeout(resolve, 0));
    http.expectOne('/api/entries/recent').flush([]);
    http.expectOne('/api/card-purchases/recent').flush([]);
    const annual = http.expectOne(request => request.url === '/api/annual-overview');
    annual.flush({
      year: Number(annual.request.params.get('year')), categories: [],
      incomeTotals: Array(12).fill(0), expenseTotals: Array(12).fill(0),
      results: Array(12).fill(0)
    });
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const nav = compiled.querySelector('aside nav[aria-label="Páginas"]');
    expect(nav).not.toBeNull();
    expect(nav?.querySelector('a[href="/lancamentos"]')?.textContent).toContain('Lançamentos');
    expect(nav?.querySelector('a[href="/carteiras"]')?.textContent).toContain('Carteiras');
    expect(nav?.querySelector('a[href="/cartoes"]')?.textContent).toContain('Cartões');
    expect(nav?.querySelector('a[href="/faturas"]')?.textContent).toContain('Faturas');
    expect(nav?.querySelector('a[href="/relacao-anual"]')?.textContent).toContain('Relação Anual');
    expect(nav?.querySelector('a[href="/relatorios"]')).toBeNull();
    expect(compiled.querySelector('h1')?.textContent).toContain('Olá, Ana');
    expect(compiled.textContent).toContain('Últimos lançamentos');
    expect(compiled.textContent).toContain('Mês do resumo');
    expect(compiled.textContent).toMatch(/R\$\s0,00/);

    const shortcutNavigation = router.navigateByUrl('/lancamentos?novo=carteira');
    await shortcutNavigation;
    fixture.detectChanges();
    http.expectOne(request => request.url === '/api/entries').flush([]);
    http.expectOne(request => request.url === '/api/card-purchases').flush([]);
    http.expectOne(request => request.url === '/api/monthly-summary')
      .flush(summary('2026-11-01'));
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(router.url).toBe('/lancamentos');
    expect(document.querySelector('.p-dialog #entry-wallet')).not.toBeNull();
    http.verify();
  });
});
