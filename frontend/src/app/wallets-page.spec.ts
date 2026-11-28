import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Wallet } from './api';
import { FinanceStore } from './finance-store';
import { WalletsPage } from './pages/wallets-page';

describe('WalletsPage', () => {
  it('opens the rename dialog with the current name and prevents an empty or unchanged save', async () => {
    await TestBed.configureTestingModule({
      imports: [WalletsPage],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    const fixture = TestBed.createComponent(WalletsPage);
    const store = TestBed.inject(FinanceStore);
    const wallet: Wallet = { id: 7, ownerUserId: 1, name: 'Dinheiro',
      type: 'CARTEIRA_DINHEIRO', institutionName: null, initialBalance: 10,
      estimatedBalance: 15, initialBalanceDate: '2026-11-01', active: true };
    store.wallets.set([wallet]);
    fixture.detectChanges();
    const trigger = (fixture.nativeElement as HTMLElement)
      .querySelector('button[aria-label="Renomear carteira Dinheiro"]') as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    const input = dialog.querySelector('#wallet-edit-name') as HTMLInputElement;
    const save = [...dialog.querySelectorAll('button')]
      .find(button => button.textContent?.trim() === 'Salvar nome') as HTMLButtonElement;
    expect(input.value).toBe('Dinheiro');
    expect(save.disabled).toBe(true);
    input.value = 'Reserva';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(save.disabled).toBe(false);
    input.value = '   ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(save.disabled).toBe(true);
  });
});
