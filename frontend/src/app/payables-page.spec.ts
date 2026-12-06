import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Api, Payable, PayablePayment } from './api';
import { FinanceStore } from './finance-store';
import { PayablesPage } from './pages/payables-page';
import { ActionConfirmation } from './action-confirmation';

const payable: Payable = {
  id: 3, ownerUserId: 1, categoryId: 2, categoryName: 'Energia',
  entityId: null, entityName: null, description: 'Conta de luz',
  necessity: 'NECESSARIA', amount: 100, dueOn: '2026-11-10',
  status: 'ATRASADA', createdAt: '2026-11-01T10:00:00Z'
};

const seriesPayable: Payable = {
  ...payable, id: 30, description: 'Internet', status: 'PENDENTE',
  dueOn: '2099-01-10', seriesId: 7, occurrenceNumber: 1, totalOccurrences: 3,
  hasFutureEditable: true
};

const lastSeriesPayable: Payable = {
  ...seriesPayable, id: 32, description: 'Internet final',
  occurrenceNumber: 3, hasFutureEditable: false
};

const paidPayable: Payable = {
  ...payable, id: 31, description: 'Água', status: 'QUITADA', dueOn: '2026-11-05'
};

const canceledPayable: Payable = {
  ...payable, id: 33, description: 'Gás', status: 'CANCELADA', dueOn: '2026-11-08'
};

const payment: PayablePayment = {
  id: 9, ownerUserId: 1, payableId: 31, walletId: 5, amount: 100,
  paidOn: '2026-11-06', createdAt: '2026-11-06T10:00:00Z',
  reversedAt: null, reversalReason: null
};

function buttonWithText(root: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll('button')]
    .find(button => button.textContent?.trim() === text) as HTMLButtonElement | undefined;
}

async function render(fixture: ComponentFixture<PayablesPage>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

function row(fixture: ComponentFixture<PayablesPage>, label: string): HTMLButtonElement {
  return [...(fixture.nativeElement as HTMLElement)
    .querySelectorAll<HTMLButtonElement>('.payable-row-trigger')]
    .find(button => button.textContent?.includes(label))!;
}

async function openRow(fixture: ComponentFixture<PayablesPage>, label: string): Promise<void> {
  row(fixture, label).click();
  await render(fixture);
}

async function openContextMenu(fixture: ComponentFixture<PayablesPage>,
                               label: string): Promise<HTMLElement | null> {
  row(fixture, label).dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, clientX: 20, clientY: 20 }));
  await render(fixture);
  return document.querySelector<HTMLElement>('.payable-context-menu');
}

function menuLabels(menu: HTMLElement | null): string[] {
  return [...(menu?.querySelectorAll('[role="menuitem"]') ?? [])]
    .map(item => item.textContent?.trim() ?? '');
}

describe('PayablesPage', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    api = {
      payables: vi.fn(() => of([payable])),
      payable: vi.fn(() => of(payable)),
      payablePayments: vi.fn(() => of([])),
      csrf: vi.fn(() => of(undefined)),
      createPayable: vi.fn(() => of(payable)),
      createPayableSeries: vi.fn(() => of([{ ...seriesPayable }])),
      updatePayable: vi.fn(() => of(payable)),
      updatePayableSeriesFrom: vi.fn(() => of([seriesPayable])),
      cancelPayableSeriesFrom: vi.fn(() => of([seriesPayable])),
      payPayable: vi.fn(() => of(payment)),
      reversePayablePayment: vi.fn(() => of(payment)),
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

  it('shows the month filter, create action and a single-line row without per-row action buttons', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    page.month = '2026-12';
    await render(fixture);

    expect(api['payables']).toHaveBeenCalledWith('2026-12');
    const host = fixture.nativeElement as HTMLElement;
    const heading = host.querySelector('.payables-heading') as HTMLElement;
    const filter = heading.querySelector('.payables-month-filter') as HTMLElement;
    expect(heading.textContent).toContain('Vencimentos e atrasadas');
    expect(heading.textContent).not.toContain('Mês de referência');
    expect(filter.getAttribute('aria-label')).toBe('Mês de referência');
    expect(filter.querySelector('.month-navigation.compact')).not.toBeNull();
    expect(buttonWithText(heading, 'Registrar conta')).toBeTruthy();

    const list = host.querySelector('#payable-list .payable-list') as HTMLElement;
    expect(list.textContent).toContain('Conta de luz');
    expect(list.textContent).toContain('Pendente (atrasada)');
    expect(list.textContent).toContain('R$');
    expect(list.textContent).not.toContain('Pagar conta');
    expect(list.textContent).not.toContain('Cancelar conta');
    expect(list.textContent).not.toContain('Editar');
    expect(list.querySelectorAll('.payable-row-trigger')).toHaveLength(1);
  });

  it('opens the edit modal on left click with correction actions and collapsed history', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    await render(fixture);
    await openRow(fixture, 'Conta de luz');

    expect(fixture.componentInstance.editOpen()).toBe(true);
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Corrigir conta a pagar');
    expect(dialog.textContent).toContain('Salvar correção');
    expect(dialog.textContent).toContain('Descartar edição');
    expect(dialog.textContent).not.toContain('Salvar esta e futuras contas');
    expect(dialog.textContent).toContain('Ver histórico');
    expect(dialog.textContent).not.toContain('Pagar conta');
    expect(dialog.textContent).not.toContain('Cancelar conta');
    expect(dialog.querySelector('[aria-label="Histórico de pagamentos"]')).toBeNull();
  });

  it('offers editing this and future accounts only when a future editable occurrence exists', async () => {
    api['payables'].mockReturnValue(of([seriesPayable, lastSeriesPayable]));
    const fixture = TestBed.createComponent(PayablesPage);
    await render(fixture);

    await openRow(fixture, 'Internet');
    expect((document.querySelector('[role="dialog"]') as HTMLElement).textContent)
      .toContain('Salvar esta e futuras contas');
    fixture.componentInstance.closeEdit();
    fixture.detectChanges();

    await openRow(fixture, 'Internet final');
    expect((document.querySelector('[role="dialog"]') as HTMLElement).textContent)
      .not.toContain('Salvar esta e futuras contas');
  });

  it('shows only applicable actions in the context menu, including future series actions', async () => {
    api['payables'].mockReturnValue(of([payable, seriesPayable, lastSeriesPayable]));
    const fixture = TestBed.createComponent(PayablesPage);
    await render(fixture);

    expect(menuLabels(await openContextMenu(fixture, 'Conta de luz')))
      .toEqual(['Pagar conta', 'Cancelar conta']);
    fixture.componentInstance.closeContextMenu(false);
    fixture.detectChanges();

    expect(menuLabels(await openContextMenu(fixture, 'Internet'))).toEqual([
      'Pagar conta', 'Cancelar conta', 'Cancelar esta e futuras contas'
    ]);
  });

  it('opens the payment modal from the context menu and registers an integral payment', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    TestBed.inject(FinanceStore).wallets.set([{
      id: 5, ownerUserId: 1, name: 'Conta', type: 'CONTA_CORRENTE',
      institutionName: 'Banco', initialBalance: 100, estimatedBalance: 100,
      initialBalanceDate: '2026-01-01', active: true
    }]);
    await render(fixture);

    const menu = await openContextMenu(fixture, 'Conta de luz');
    buttonWithText(menu!, 'Pagar conta')!.click();
    await render(fixture);

    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.textContent).toContain('Registrar pagamento');
    expect(dialog.textContent).toContain('Conta de luz');
    expect(dialog.textContent).toContain('Vencimento 10/11/2026');
    expect(dialog.textContent).not.toContain('Registrar pagamento integral');
    expect(buttonWithText(dialog, 'Registrar compra')).toBeTruthy();

    page.walletId = 5;
    page.paidOn = '2026-11-20';
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);
    await page.pay();
    await render(fixture);

    expect(api['payPayable']).toHaveBeenCalledWith(3, 5, '2026-11-20', undefined);
    expect(page.paymentOpen()).toBe(false);
    expect(page.notice()).toContain('Pagamento integral registrado');
  });

  it('keeps the corrected whole value when the payment fails', async () => {
    api['payPayable'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    await render(fixture);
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
    await render(fixture);
    page.openPayment(payable);
    page.walletId = 5;
    page.paidOn = '2026-11-20';
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(false);

    await page.pay();

    expect(api['payPayable']).not.toHaveBeenCalled();
    expect(api['csrf']).not.toHaveBeenCalled();
    expect(page.paymentOpen()).toBe(true);
    expect(page.walletId).toBe(5);
  });

  it('shows read-only details and expanded history for a paid account', async () => {
    api['payables'].mockReturnValue(of([paidPayable]));
    api['payablePayments'].mockReturnValue(of([
      { ...payment, reversedAt: '2026-11-12T00:00:00Z', reversalReason: 'Correção' }
    ]));
    const fixture = TestBed.createComponent(PayablesPage);
    await render(fixture);
    await openRow(fixture, 'Água');

    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.textContent).toContain('Detalhes da conta a pagar');
    expect(dialog.textContent).toContain('já foi quitada');
    expect(dialog.textContent).toContain('Histórico de pagamentos');
    expect(dialog.textContent).toContain('Estornado');
    expect(dialog.textContent).not.toContain('Salvar correção');
    expect(dialog.textContent).toContain('Fechar');
  });

  it('opens details without a context menu for a canceled account', async () => {
    api['payables'].mockReturnValue(of([canceledPayable]));
    const fixture = TestBed.createComponent(PayablesPage);
    await render(fixture);

    expect(await openContextMenu(fixture, 'Gás')).toBeNull();
    await openRow(fixture, 'Gás');
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.textContent).toContain('Detalhes da conta a pagar');
    expect(dialog.textContent).toContain('foi cancelada');
    expect(dialog.textContent).not.toContain('Salvar correção');
  });

  it('reverses a payment through the paid account menu with a required reason', async () => {
    api['payables'].mockReturnValue(of([paidPayable]));
    api['payablePayments'].mockReturnValue(of([payment]));
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    await render(fixture);

    const menu = await openContextMenu(fixture, 'Água');
    expect(menuLabels(menu)).toEqual(['Estornar pagamento']);
    buttonWithText(menu!, 'Estornar pagamento')!.click();
    await render(fixture);

    expect(page.reversalOpen()).toBe(true);
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.textContent).toContain('Estornar pagamento');
    expect(buttonWithText(dialog, 'Estornar registro')?.disabled).toBe(true);

    page.reversalReason = 'Pagamento lançado em duplicidade';
    await page.reverse();
    await render(fixture);

    expect(api['reversePayablePayment']).toHaveBeenCalledWith(
      31, 9, 'Pagamento lançado em duplicidade');
    expect(page.reversalOpen()).toBe(false);
    expect(page.notice()).toContain('Pagamento estornado');
  });

  it('cancels a single account and this and future accounts when confirmed', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    await render(fixture);
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);

    await page.cancel(payable);
    expect(api['cancelPayable']).toHaveBeenCalledWith(3);
    expect(page.notice()).toContain('Conta cancelada');

    await page.cancelFuture(seriesPayable);
    expect(api['cancelPayableSeriesFrom']).toHaveBeenCalledWith(7, 1);

    await page.cancelFuture({ ...seriesPayable, hasFutureEditable: false });
    expect(api['cancelPayableSeriesFrom']).toHaveBeenCalledTimes(1);
  });

  it('creates a monthly series and updates this and future occurrences when chosen', async () => {
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    await render(fixture);

    page.categoryId = 2;
    page.necessity = 'NECESSARIA';
    page.amount = 80;
    page.dueOn = '2099-01-31';
    page.inSeries = true;
    page.totalOccurrences = 2;
    await page.saveCreate();
    expect(api['createPayableSeries']).toHaveBeenCalledWith(expect.objectContaining({
      amount: 80, dueOn: '2099-01-31', totalOccurrences: 2
    }));
    expect(page.notice()).toContain('Série cadastrada');

    await page.openEdit(seriesPayable);
    page.editAmount = 90;
    await page.saveEdit('future');
    expect(api['updatePayableSeriesFrom']).toHaveBeenCalledWith(7, 1,
      expect.objectContaining({ amount: 90 }));
    expect(page.notice()).toContain('série atualizadas');
  });

  it('keeps the create modal open with entered data when creation fails', async () => {
    api['createPayable'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    const fixture = TestBed.createComponent(PayablesPage);
    const page = fixture.componentInstance;
    await render(fixture);
    page.openCreate();
    page.categoryId = 2;
    page.necessity = 'NECESSARIA';
    page.description = 'Luz de novembro';
    page.amount = 100;
    page.dueOn = '2026-11-10';

    await page.saveCreate();
    fixture.detectChanges();

    expect(page.createOpen()).toBe(true);
    expect(page.createError()).toContain('Confira os dados');
    expect(page.description).toBe('Luz de novembro');
    expect(page.amount).toBe(100);
    expect(document.querySelector('[role="dialog"] [role="alert"]')).not.toBeNull();
  });

  it('ignores an older month response and shows the newest list', async () => {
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
});
