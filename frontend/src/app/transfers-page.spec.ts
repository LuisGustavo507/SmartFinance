import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';
import { FinanceStore } from './finance-store';
import { TransfersPage } from './pages/transfers-page';

describe('TransfersPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TransfersPage],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
  });

  it('keeps the form and month navigation without the removed descriptions', () => {
    const store = TestBed.inject(FinanceStore);
    store.transferMonth = '2026-12';
    const fixture = TestBed.createComponent(TransfersPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h1')?.textContent).toBe('Transferências');
    expect(page.querySelector('.page-subtitle')).toBeNull();
    expect(page.querySelector('.transfers-list-column')).not.toBeNull();
    expect(page.querySelector('label[for="transfer-month"]')?.textContent)
      .toBe('Mês das transferências');
    expect(page.textContent).not.toContain('Mês (UTC)');
    expect(page.querySelector('#transfer-month')).not.toBeNull();
    expect(page.textContent).toContain('dezembro de 2026');
    expect(page.querySelector('form label[for="transfer-source"]')?.textContent).toBe('Origem');
    expect(page.querySelector('form label[for="transfer-destination"]')?.textContent).toBe('Destino');
    expect(page.querySelector('form button[type="submit"]')?.textContent).toContain('Registrar transferência');
  });

  it('still updates the selected month and reloads the transfers', () => {
    const store = TestBed.inject(FinanceStore);
    const reload = vi.spyOn(store, 'loadTransfers').mockResolvedValue(undefined);
    const fixture = TestBed.createComponent(TransfersPage);
    fixture.detectChanges();

    fixture.componentInstance.changeMonth('2026-11');

    expect(store.transferMonth).toBe('2026-11');
    expect(reload).toHaveBeenCalledOnce();
  });
});
