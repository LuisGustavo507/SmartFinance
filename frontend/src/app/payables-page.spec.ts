import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Api, Payable } from './api';
import { FinanceStore } from './finance-store';
import { PayablesPage } from './pages/payables-page';
import { ActionConfirmation } from './action-confirmation';

const payable: Payable = {
  id: 3, ownerUserId: 1, categoryId: 2, categoryName: 'Energia',
  entityId: null, entityName: null, description: 'Conta de luz',
  necessity: 'NECESSARIA', amount: 100, dueOn: '2026-11-10',
  status: 'ATRASADA', createdAt: '2026-11-01T10:00:00Z'
};

describe('PayablesPage', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    api = {
      payables: vi.fn(() => of([payable])),
      payable: vi.fn(() => of(payable)),
      payablePayments: vi.fn(() => of([])),
      csrf: vi.fn(() => of(undefined)),
      createPayable: vi.fn(() => of(payable)),
      createPayableSeries: vi.fn(() => of([{ ...payable, seriesId: 7,
        occurrenceNumber: 1, totalOccurrences: 2 }])),
      updatePayable: vi.fn(() => of(payable)),
      updatePayableSeriesFrom: vi.fn(() => of([payable])),
      cancelPayableSeriesFrom: vi.fn(() => of([payable])),
      payPayable: vi.fn(() => of({})),
      reversePayablePayment: vi.fn(() => of({})),
      cancelPayable: vi.fn(() => of(undefined)),
      wallets: vi.fn(() => of([])),
      monthlySummary: vi.fn(() => of({
        month: '2026-11-01', realizedIncome: 0, realizedExpenses: 0, realizedResult: 0,
        plannedIncome: 0, plannedExpenses: 0, pendingExpenses: 100, projectedResult: -100
      }))
    };
    await TestBed.configureTestingModule({
      imports: [PayablesPage],
      providers: [{ provide: Api, useValue: api }, provideRouter([])]
    }).compileComponents();
  });

  it('shows a compact month filter and overdue obligations even for another month', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    fixture.componentInstance.month = '2026-12';
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(api['payables']).toHaveBeenCalledWith('2026-12');
    expect(text).toContain('Conta de luz');
    expect(text).toContain('Atrasada');
    expect(text).not.toContain('Não registre a mesma despesa também em Lançamentos');
    expect(text).not.toContain('Mês de vencimento');
    expect(text).not.toContain('Consultar');
    expect(text).not.toContain('Detalhes');
    expect(text).toContain('Pagar');
    expect(text).not.toContain('dezembro de 2026');
    const page = fixture.nativeElement as HTMLElement;
    const filter = page.querySelector('.filter') as HTMLElement;
    const heading = page.querySelector('.payables-heading') as HTMLElement;
    const list = page.querySelector('.payable-list') as HTMLElement;
    expect(heading.textContent).toContain('Vencimentos e atrasadas');
    expect(heading.contains(filter)).toBe(true);
    expect(filter.getAttribute('aria-label')).toBe('Mês de referência');
    expect(heading.querySelector('.month-navigation.compact')).not.toBeNull();
    expect(list.tabIndex).toBe(0);
    expect(filter.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('opens payment in a dialog and keeps history in the listing card', async () => {
    api['payablePayments'].mockReturnValue(of([{
      id: 9, amount: 90, paidOn: '2026-11-11', reversedAt: '2026-11-12T00:00:00Z',
      reversalReason: 'Correção'
    }]));
    const fixture = TestBed.createComponent(PayablesPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const payButton = [...host.querySelectorAll('button')]
      .find(button => button.textContent?.trim() === 'Pagar')!;
    payButton.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.paymentOpen()).toBe(true);
    expect(document.querySelector('.p-dialog [role="dialog"]') ??
      document.querySelector('[role="dialog"]')).not.toBeNull();
    expect((document.querySelector('[role="dialog"]') as HTMLElement).textContent)
      .toContain('Registrar pagamento integral');
    expect(host.querySelector('.payment-history')?.textContent).toContain('Estornado');
    expect(host.querySelectorAll('.payables-main p-card').length).toBe(1);
    expect((document.querySelector('[role="dialog"]') as HTMLElement).textContent)
      .not.toContain('Histórico de pagamentos');
    fixture.componentInstance.closePayment();
    fixture.detectChanges();
    expect(fixture.componentInstance.paymentOpen()).toBe(false);
    expect(host.querySelector('.payment-history')?.textContent).toContain('Estornado');
  });

  it('automatically loads a new month and ignores an older response', async () => {
    const first = new Subject<Payable[]>();
    const second = new Subject<Payable[]>();
    api['payables'].mockReturnValueOnce(first).mockReturnValueOnce(second);
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    page.month = '2026-12';
    fixture.detectChanges();

    page.changeMonth('2027-01');
    expect(api['payables']).toHaveBeenNthCalledWith(1, '2026-12');
    expect(api['payables']).toHaveBeenNthCalledWith(2, '2027-01');
    second.next([{ ...payable, id: 4, description: 'Janeiro' }]);
    second.complete();
    await fixture.whenStable();
    first.next([payable]);
    first.complete();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.payables()[0].description).toBe('Janeiro');
    expect(page.loading()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Janeiro');
  });

  it('preserves input and reports an error if creating a payable fails', async () => {
    api['createPayable'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    const store = TestBed.inject(FinanceStore);
    store.categories.set([{ id: 2, ownerUserId: 1, name: 'Energia',
      kind: 'DESPESA', active: true }]);
    fixture.detectChanges();
    await fixture.whenStable();
    page.categoryId = 2;
    page.necessity = 'NECESSARIA';
    page.description = 'Luz de novembro';
    page.amount = 100;
    page.dueOn = '2026-11-10';
    fixture.detectChanges();
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
      .find(element => element.textContent?.includes('Cadastrar conta'))!;
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.error()).toContain('Confira os dados');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).not.toBeNull();
    expect(page.description).toBe('Luz de novembro');
    expect(page.amount).toBe(100);
  });

  it('registers one integral payment and refreshes visible state', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    const store = TestBed.inject(FinanceStore);
    store.wallets.set([{ id: 5, ownerUserId: 1, name: 'Conta', type: 'CONTA_CORRENTE',
      institutionName: 'Banco', initialBalance: 100, estimatedBalance: 100,
      initialBalanceDate: '2026-01-01', active: true }]);
    fixture.detectChanges();
    await fixture.whenStable();
    page.openPayment(payable);
    await fixture.whenStable();
    fixture.detectChanges();
    const walletSelect = document.querySelector('#payment-wallet') as HTMLSelectElement;
    walletSelect.value = [...walletSelect.options].find(option => option.textContent === 'Conta')!.value;
    walletSelect.dispatchEvent(new Event('change'));
    page.paidOn = '2026-11-20';
    const confirm = vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const button = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
      .find(element => element.textContent?.includes('Registrar pagamento integral'))!;
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api['payPayable']).toHaveBeenCalledWith(3, 5, '2026-11-20', undefined);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Pagamento integral registrado');
    expect(confirm).toHaveBeenCalledWith('Confirmar pagamento',
      expect.stringMatching(/R\$\s+100,00/), 'Confirmar pagamento', false);
  });

  it('confirms the corrected whole value and preserves it for retry after failure', async () => {
    api['payPayable'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    page.openPayment(payable);
    page.walletId = 5;
    page.paymentAmount = 120;
    page.paidOn = '2026-11-20';
    const confirm = vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);
    await page.pay();
    fixture.detectChanges();
    expect(api['payPayable']).toHaveBeenCalledWith(3, 5, '2026-11-20', 120);
    expect(confirm).toHaveBeenCalledWith('Confirmar pagamento',
      expect.stringMatching(/120,00.*valor da obrigação será atualizado/),
      'Confirmar pagamento', false);
    expect(page.paymentOpen()).toBe(true);
    expect(page.paymentAmount).toBe(120);
    expect((document.querySelector('[role="dialog"]') as HTMLElement).textContent)
      .toContain('Não foi possível registrar o pagamento');
  });

  it('keeps the payment form and does not debit when confirmation is declined', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await page.select(payable);
    page.walletId = 5;
    page.paidOn = '2026-11-20';
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(false);

    await page.pay();

    expect(api['payPayable']).not.toHaveBeenCalled();
    expect(api['csrf']).not.toHaveBeenCalled();
    expect(page.walletId).toBe(5);
    expect(page.paidOn).toBe('2026-11-20');
  });

  it('creates a monthly series and edits only this and future occurrences when chosen', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    const store = TestBed.inject(FinanceStore);
    store.categories.set([{ id: 2, ownerUserId: 1, name: 'Energia',
      kind: 'DESPESA', active: true }]);
    fixture.detectChanges();
    await fixture.whenStable();
    page.categoryId = 2;
    page.necessity = 'NECESSARIA';
    page.amount = 80;
    page.dueOn = '2026-01-31';
    page.inSeries = true;
    page.totalOccurrences = 2;
    await page.save();
    expect(api['createPayableSeries']).toHaveBeenCalledWith(expect.objectContaining({
      amount: 80, dueOn: '2026-01-31', totalOccurrences: 2
    }));
    expect(page.notice()).toContain('Série cadastrada');
    const seriesPayable = { ...payable, seriesId: 7, occurrenceNumber: 2,
      totalOccurrences: 2 };
    page.startEdit(seriesPayable, true);
    page.amount = 90;
    await page.save();
    expect(api['updatePayableSeriesFrom']).toHaveBeenCalledWith(7, 2,
      expect.objectContaining({ amount: 90 }));
    expect(page.notice()).toContain('série atualizadas');
  });

  it('does not suggest repeating a successful payment when refreshing the list fails', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await page.select(payable);
    page.walletId = 5;
    page.paidOn = '2026-11-20';
    api['payables'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);
    await page.pay();
    fixture.detectChanges();
    expect(api['payPayable']).toHaveBeenCalledTimes(1);
    expect(page.notice()).toContain('Pagamento integral registrado');
    expect(page.error()).toContain('operação foi concluída');
    expect(page.selected()).toBeNull();
    expect(page.loadFailed()).toBe(true);
  });
});
