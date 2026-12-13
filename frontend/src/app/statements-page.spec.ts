import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router, RouterLink } from '@angular/router';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';
import { of } from 'rxjs';
import { Api, CardPurchase, CardStatement } from './api';
import { ActionConfirmation } from './action-confirmation';
import { FinanceStore } from './finance-store';
import { StatementsPage } from './pages/statements-page';

const cards = [
  { id: 3, ownerUserId: 1, name: 'Cartão Gold', institutionName: 'Banco Teste',
    closingDay: 28, dueDay: 5, creditLimit: null, defaultPaymentWalletId: null, active: true },
  { id: 4, ownerUserId: 1, name: 'Cartão Prata', institutionName: 'Banco Teste',
    closingDay: 28, dueDay: 5, creditLimit: null, defaultPaymentWalletId: null, active: false }
];

const installment = {
  id: 11, purchaseId: 7, statementId: 21, number: 1, amount: 50, status: 'ATIVA' as const,
  description: 'Compra Gold', categoryId: 5, categoryName: 'Mercado',
  entityId: null, entityName: null, statementDueDate: '2026-12-05',
  statementReferenceMonth: '2026-12', statementStatus: 'ABERTA' as const
};

const statement: CardStatement = {
  id: 21, ownerUserId: 1, cardId: 3, referenceMonth: '2026-12',
  closingDate: '2026-11-28', dueDate: '2026-12-05', status: 'ABERTA',
  totalAmount: 50, appliedCredits: 0, projectedCredits: 5,
  closedAmount: null, paidAmount: 0, paidOn: null, installments: [installment]
};
const purchase: CardPurchase = {
  id: 7, ownerUserId: 1, cardId: 3, categoryId: 5, entityId: null,
  description: 'Compra Gold', totalAmount: 50, purchasedOn: '2026-11-20',
  installmentCount: 1, necessity: 'NEUTRA', status: 'ATIVA', installments: [installment]
};

describe('StatementsPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StatementsPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
  });

  it('shows only the selected card and month, with the backend statement total', () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    store.cards.set(cards);
    store.statementCardId = 3;
    store.statementMonth = '2026-12';
    store.cardStatements.set([
      { ...statement, id: 23, referenceMonth: '2026-11', totalAmount: 30,
        installments: [{ ...installment, id: 13, description: 'Compra Novembro', amount: 30 }] },
      statement,
      { ...statement, id: 22, cardId: 4, totalAmount: 70,
        installments: [{ ...installment, id: 12, description: 'Compra Prata', amount: 70 }] }
    ]);
    store.cardCredits.set([
      { id: 1, purchaseId: 7, cardId: 3, originalAmount: 8, availableAmount: 8, createdAt: '2026-12-01T00:00:00Z' },
      { id: 2, purchaseId: 8, cardId: 4, originalAmount: 20, availableAmount: 20, createdAt: '2026-12-01T00:00:00Z' }
    ]);

    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h1')?.textContent).toContain('Faturas');
    const purchaseLink = fixture.debugElement.query(By.css('p-button[label="Registrar compra"]'))
      .injector.get(RouterLink);
    expect(TestBed.inject(Router).serializeUrl(purchaseLink.urlTree!))
      .toBe('/lancamentos?novo=cartao');
    expect(page.textContent).toContain('Fatura de Cartão Gold');
    expect(page.textContent).toContain('Compra Gold');
    expect(page.textContent).toContain('Gastos previstos');
    expect(page.textContent).toContain('Total de gastos da fatura');
    const overview = page.querySelector('.statement-overview') as HTMLElement;
    expect(overview.textContent).toContain('Banco Teste');
    const activeList = page.querySelector('.statement-installments') as HTMLElement;
    const scroll = page.querySelector('.statement-scroll') as HTMLElement;
    expect(overview).not.toBeNull();
    expect(activeList).not.toBeNull();
    expect(overview.compareDocumentPosition(activeList) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(overview.textContent).toMatch(/R\$\s50,00/);
    expect(scroll.tabIndex).toBe(0);
    expect(page.textContent).toMatch(/R\$\s50,00/);
    expect(page.textContent).not.toContain('líquido previsto');
    expect(page.textContent).not.toContain('Fechamento em');
    expect(page.textContent).not.toContain('Mês de referência');
    expect(page.querySelector('.statement-card .statement-scroll')).not.toBeNull();
    expect(page.textContent).not.toContain('Compra Prata');
    expect(page.textContent).not.toContain('Compra Novembro');
    expect(page.textContent).toContain('Compra #7');
    expect(page.textContent).not.toContain('Compra #8');
    expect(page.querySelector('option')?.textContent).toContain('Selecione um cartão');
    expect(page.textContent).toContain('Cartão Prata (inativo)');
  });

  it('separates canceled and reversed items without hiding their history', async () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(TestBed.inject(Api), 'cardPurchase').mockReturnValue(of({
      ...purchase, status: 'ESTORNADA',
      installments: [{ ...installment, status: 'ESTORNADA', statementStatus: 'FECHADA' }]
    }));
    vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    store.cards.set(cards);
    store.statementCardId = 3;
    store.statementMonth = '2026-12';
    store.cardStatements.set([{
      ...statement, status: 'FECHADA', totalAmount: 60, closedAmount: 60,
      installments: [
        installment,
        { ...installment, id: 12, status: 'CANCELADA', description: 'Cancelada', amount: 15 },
        { ...installment, id: 13, status: 'ESTORNADA', description: 'Estornada', amount: 10 }
      ]
    }]);

    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const active = page.querySelector('section[aria-label="Gastos da fatura"]')!;
    const history = page.querySelector('section[aria-label="Itens cancelados e estornados"]')!;
    expect(active.textContent).toContain('Compra Gold');
    expect(active.textContent).not.toContain('Cancelada');
    expect(history.textContent).toContain('Cancelada');
    expect(history.textContent).toContain('Estornada');
    expect(page.textContent).toMatch(/R\$\s60,00/);
    expect(page.textContent).toContain('Valor a pagar');
    const historicalButton = history.querySelector('button.statement-row-trigger') as HTMLButtonElement;
    historicalButton.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('Entidade (opcional)');
    expect((dialog.querySelector('#purchase-edit-category') as HTMLSelectElement).disabled).toBe(true);
    expect(dialog.textContent).not.toContain('Estornar compra inteira');
  });

  it('opens the purchase editor and reverses the whole purchase from its context menu', async () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(TestBed.inject(Api), 'cardPurchase').mockReturnValue(of(purchase));
    vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    const reverse = vi.spyOn(store, 'reverseCardPurchase').mockResolvedValue(undefined);
    store.cards.set(cards);
    store.statementCardId = 3;
    store.statementMonth = '2026-12';
    store.cardStatements.set([statement]);
    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const row = page.querySelector('.statement-installments li') as HTMLElement;
    const trigger = row.querySelector('button.statement-row-trigger') as HTMLButtonElement;
    expect(row.querySelectorAll('button')).toHaveLength(2);
    expect(trigger.getAttribute('aria-label')).toContain('R$');
    trigger.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('Cartão Gold');
    expect((dialog.querySelector('#purchase-edit-description') as HTMLInputElement).value).toBe('Compra Gold');
    expect(dialog.textContent).toContain('Categoria');
    expect(dialog.textContent).toContain('Necessidade');
    expect(dialog.textContent).toContain('Descrição (opcional)');
    expect(dialog.textContent).not.toContain('Estornar compra inteira');
    fixture.componentInstance.closePurchase();
    trigger.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 20, clientY: 20 }));
    fixture.detectChanges();
    const menu = page.querySelector('.statement-context-menu') as HTMLElement;
    expect(menu.getAttribute('role')).toBe('menu');
    menu.querySelector('button')!.click();
    await fixture.whenStable();
    expect(reverse).toHaveBeenCalledWith(7);
  });

  it('keeps an inactive entity visible when reviewing a linked purchase', async () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(TestBed.inject(Api), 'cardPurchase').mockReturnValue(of({
      ...purchase, entityId: 9, installments: [{ ...installment, entityId: 9, entityName: 'Fornecedor antigo' }]
    }));
    vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    store.cards.set(cards);
    store.statementCardId = 3;
    store.statementMonth = '2026-12';
    store.counterparties.set([{ id: 9, ownerUserId: 1, name: 'Fornecedor antigo', active: false }]);
    store.cardStatements.set([{ ...statement,
      installments: [{ ...installment, entityId: 9, entityName: 'Fornecedor antigo' }] }]);
    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector('button.statement-row-trigger')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const select = document.querySelector('#purchase-edit-entity') as HTMLSelectElement;
    expect([...select.options].map(option => option.textContent)).toEqual([
      'Sem entidade', 'Fornecedor antigo (inativa)'
    ]);
    expect(select.selectedIndex).toBe(1);
  });

  it('saves all editable purchase metadata without changing financial values', async () => {
    const store = TestBed.inject(FinanceStore);
    const api = TestBed.inject(Api);
    vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    vi.spyOn(api, 'csrf').mockReturnValue(of(undefined));
    const update = vi.spyOn(api, 'updateCardPurchase').mockReturnValue(of(purchase));
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);
    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    page.editingPurchase.set(purchase);
    page.purchaseCategoryId = 6;
    page.purchaseNecessity = 'FUTIL';
    page.purchaseDescription = 'Compra corrigida';
    page.purchaseEntityId = 9;

    await page.savePurchase();

    expect(update).toHaveBeenCalledWith(7, {
      categoryId: 6, necessity: 'FUTIL', description: 'Compra corrigida', entityId: 9
    });
    expect(store.notice()).toBe('Compra atualizada.');
    expect(page.editingPurchase()).toBeNull();
  });

  it('only saves the entity of a closed purchase', async () => {
    const store = TestBed.inject(FinanceStore);
    const api = TestBed.inject(Api);
    vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    vi.spyOn(api, 'csrf').mockReturnValue(of(undefined));
    const details = vi.spyOn(api, 'updateCardPurchase');
    const entity = vi.spyOn(api, 'updateCardPurchaseEntity').mockReturnValue(of(purchase));
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);
    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    page.editingPurchase.set({
      ...purchase, installments: [{ ...installment, statementStatus: 'FECHADA' }]
    });
    page.purchaseCategoryId = purchase.categoryId;
    page.purchaseNecessity = purchase.necessity;
    page.purchaseDescription = purchase.description;
    page.purchaseEntityId = 9;

    await page.savePurchase();

    expect(entity).toHaveBeenCalledWith(7, 9);
    expect(details).not.toHaveBeenCalled();
  });

  it('opens the contextual reversal action with the keyboard and keeps history read-only', () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    store.cards.set(cards);
    store.statementCardId = 3;
    store.statementMonth = '2026-12';
    store.cardStatements.set([{ ...statement, installments: [
      installment, { ...installment, id: 12, status: 'CANCELADA' }
    ] }]);
    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const active = page.querySelector('.statement-installments .statement-row-trigger')!;
    active.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
    fixture.detectChanges();
    expect(page.querySelector('.statement-context-menu [role="menuitem"]')?.textContent)
      .toContain('Estornar compra inteira');
    page.querySelector('.statement-context-menu')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(page.querySelector('.statement-context-menu')).toBeNull();
    const history = page.querySelector('.statement-history .statement-row-trigger')!;
    history.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
    fixture.detectChanges();
    expect(page.querySelector('.statement-context-menu')).toBeNull();
  });

  it('keeps payment available for a closed statement', () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    store.cards.set(cards);
    store.statementCardId = 3;
    store.statementMonth = '2026-12';
    store.paymentWalletId = 6;
    store.cardStatements.set([{ ...statement, status: 'FECHADA', closedAmount: 50 }]);
    store.wallets.set([{ id: 6, ownerUserId: 1, name: 'Conta corrente', initialBalance: 500,
      estimatedBalance: 500, initialBalanceDate: '2026-01-01', active: true,
      type: 'CARTEIRA_DINHEIRO', institutionName: null }]);

    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const pay = [...page.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Pagar fatura')) as HTMLButtonElement;
    pay.click();
    fixture.detectChanges();
    expect(page.querySelector('#payment-wallet')).not.toBeNull();
    expect(page.querySelector('#payment-date')).not.toBeNull();
    const payStatement = vi.spyOn(store, 'payStatement').mockResolvedValue(undefined);
    const confirm = [...page.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Confirmar pagamento')) as HTMLButtonElement;
    confirm.click();
    expect(payStatement).toHaveBeenCalled();
  });

  it('guides selection, missing cards, loading and retry after failure', () => {
    const store = TestBed.inject(FinanceStore);
    const reload = vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    store.cards.set(cards);
    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Selecione um cartão');

    store.cardsLoading.set(true);
    fixture.detectChanges();
    expect(page.textContent).toContain('Carregando faturas');
    store.cardsLoading.set(false);
    store.cardsLoadFailed.set(true);
    fixture.detectChanges();
    expect(page.textContent).toContain('Não foi possível carregar as faturas.');
    const retry = [...page.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Tentar novamente')) as HTMLButtonElement;
    retry.click();
    expect(reload).toHaveBeenCalledTimes(2);

    store.cardsLoadFailed.set(false);
    store.cards.set([]);
    fixture.detectChanges();
    expect(page.textContent).toContain('Cadastrar cartão');
  });

  it('keeps reversal credits visible even when the selected month has no statement', () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    store.cards.set(cards);
    store.statementCardId = 3;
    store.statementMonth = '2026-12';
    store.cardStatements.set([]);
    store.cardCredits.set([
      { id: 1, purchaseId: 7, cardId: 3, originalAmount: 8,
        availableAmount: 8, createdAt: '2026-12-01T00:00:00Z' }
    ]);
    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Nenhuma fatura');
    expect(page.querySelector('.statement-scroll')?.textContent).toContain('Compra #7');
  });

  it('clears hidden edit and payment forms when switching card or month', () => {
    const store = TestBed.inject(FinanceStore);
    const reload = vi.spyOn(store, 'loadCards').mockResolvedValue(undefined);
    store.cards.set(cards);
    const fixture = TestBed.createComponent(StatementsPage);
    fixture.detectChanges();

    store.paymentStatementId = 21;
    fixture.componentInstance.editingPurchase.set(purchase);
    fixture.componentInstance.cardChanged();
    expect(store.paymentStatementId).toBeNull();
    expect(fixture.componentInstance.editingPurchase()).toBeNull();

    store.paymentStatementId = 21;
    fixture.componentInstance.loadStatements();
    expect(store.paymentStatementId).toBeNull();
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
