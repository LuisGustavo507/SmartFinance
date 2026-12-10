import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture } from '@angular/core/testing';
import { EntriesPage } from './pages/entries-page';
import { FinanceStore } from './finance-store';
import { vi } from 'vitest';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { ActionConfirmation } from './action-confirmation';

const entry = {
  id: 11, ownerUserId: 1, walletId: 3, categoryId: 4,
  entityId: null, entityName: null, kind: 'DESPESA' as const,
  status: 'PREVISTO' as const, description: 'Aluguel', amount: 40,
  expectedOn: '2099-01-31', occurredOn: null,
  referenceMonth: '2099-01-01', effectiveAt: null,
  createdAt: '2026-11-15T10:00:00Z',
  seriesId: 8, occurrenceNumber: 1, totalOccurrences: 3, necessity: null
};

const plainEntry = {
  ...entry, id: 11, seriesId: null, occurrenceNumber: null, totalOccurrences: null
};

const wallet = {
  id: 3, ownerUserId: 1, name: 'Conta corrente', initialBalance: 0,
  estimatedBalance: 0, initialBalanceDate: '2026-01-01', active: true,
  type: 'CARTEIRA_DINHEIRO' as const, institutionName: null
};

const cardPurchase = {
  id: 32, ownerUserId: 1, cardId: 7, categoryId: 4, entityId: null,
  description: 'Compra no cartão', totalAmount: 90, purchasedOn: '2026-12-04',
  installmentCount: 2, necessity: 'NEUTRA' as const, status: 'ATIVA' as const,
  installments: [1, 2].map(number => ({
    id: number, purchaseId: 32, statementId: number, number, amount: 45,
    status: 'ATIVA' as const, statementStatus: 'PROJETADA' as const,
    description: 'Compra no cartão', categoryId: 4, categoryName: 'Mercado',
    entityId: null, entityName: null, statementDueDate: '2027-01-05',
    statementReferenceMonth: '2027-01'
  }))
};

async function openCreate(fixture: ComponentFixture<EntriesPage>): Promise<HTMLElement> {
  fixture.detectChanges();
  (fixture.nativeElement.querySelector('#entry-create-trigger button') as HTMLButtonElement).click();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return document.querySelector('.p-dialog') as HTMLElement;
}

async function openFirstEntry(fixture: ComponentFixture<EntriesPage>): Promise<HTMLElement> {
  fixture.detectChanges();
  (fixture.nativeElement.querySelector('#entry-list .entry-row-trigger') as HTMLButtonElement).click();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return document.querySelector('.p-dialog') as HTMLElement;
}

describe('EntriesPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EntriesPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('shows the title without the introductory text', () => {
    const fixture = TestBed.createComponent(EntriesPage);
    fixture.detectChanges();
    const header = (fixture.nativeElement as HTMLElement).querySelector('.page-header');
    expect(header?.querySelector('h1')?.textContent).toBe('Lançamentos');
    expect(header?.querySelector('.page-subtitle')).toBeNull();
  });

  it.each([
    ['carteira', 'wallet'],
    ['cartao', 'card']
  ] as const)('opens the create dialog from the %s shortcut and consumes the URL command',
    async (shortcut, paymentMethod) => {
      const route = TestBed.inject(ActivatedRoute);
      const router = TestBed.inject(Router);
      vi.spyOn(route.snapshot.queryParamMap, 'get').mockReturnValue(shortcut);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(EntriesPage);
      const store = TestBed.inject(FinanceStore);
      store.entryPaymentMethod = paymentMethod === 'card' ? 'wallet' : 'card';
      store.error.set('Erro antigo');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fixture.componentInstance.createOpen()).toBe(true);
      expect(store.entryPaymentMethod).toBe(paymentMethod);
      expect(store.error()).toBe('');
      const dialog = document.querySelector('.p-dialog') as HTMLElement;
      expect(dialog.querySelector('#entry-payment-method')).not.toBeNull();
      expect(dialog.querySelector(paymentMethod === 'card' ? '#purchase-card' : '#entry-wallet'))
        .not.toBeNull();
      expect(navigate).toHaveBeenCalledWith([], {
        relativeTo: route, queryParams: { novo: null },
        queryParamsHandling: 'merge', replaceUrl: true
      });
    });

  it('does not open the create dialog on a regular visit to the entries list', () => {
    const fixture = TestBed.createComponent(EntriesPage);
    fixture.detectChanges();
    expect(fixture.componentInstance.createOpen()).toBe(false);
  });

  it('lists purchases in the purchase month and edits metadata without financial fields', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([plainEntry]);
    store.monthPurchases.set([cardPurchase]);
    store.cards.set([{ id: 7, ownerUserId: 1, name: 'Cartão Gold', institutionName: null,
      closingDay: 28, dueDay: 5, creditLimit: null, defaultPaymentWalletId: null, active: true }]);
    store.categories.set([{ id: 4, ownerUserId: 1, name: 'Mercado', kind: 'DESPESA', active: true }]);
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const monthList = page.querySelector('#entry-list .entry-month-list') as HTMLElement;
    expect(monthList.classList.contains('scroll-area')).toBe(true);
    expect(monthList.tabIndex).toBe(0);
    expect(monthList.getAttribute('aria-label')).toBe('Lançamentos do mês');
    expect(monthList.contains(page.querySelector('#entry-create-trigger'))).toBe(false);
    expect(page.querySelectorAll('#entry-list .entry-row-trigger').length).toBe(2);
    expect(page.querySelector('#entry-list')?.textContent).toContain('Cartão: Cartão Gold');
    (page.querySelector('[aria-label^="Detalhes da compra no cartão"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    expect(dialog.querySelector('#purchase-edit-category')).not.toBeNull();
    expect(dialog.querySelector('#purchase-edit-necessity')).not.toBeNull();
    expect(dialog.querySelector('#purchase-edit-description')).not.toBeNull();
    expect(dialog.querySelector('#purchase-edit-entity')).not.toBeNull();
    expect(dialog.querySelector('#edit-amount')).toBeNull();
    expect(dialog.textContent).toContain('estorne a compra em Faturas');
  });

  it('only offers entity correction when a purchase has a closed installment', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.monthPurchases.set([{
      ...cardPurchase, installments: [
        { ...cardPurchase.installments[0], statementStatus: 'FECHADA' as const },
        cardPurchase.installments[1]
      ]
    }]);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[aria-label^="Detalhes da compra no cartão"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    expect((dialog.querySelector('#purchase-edit-category') as HTMLSelectElement).disabled).toBe(true);
    expect((dialog.querySelector('#purchase-edit-entity') as HTMLSelectElement).disabled).toBe(false);
    expect(dialog.textContent).toContain('Somente a entidade pode ser corrigida');
  });

  it('saves the entire purchase metadata and refreshes the selected month', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    const http = TestBed.inject(HttpTestingController);
    store.monthPurchases.set([cardPurchase]);
    store.categories.set([{ id: 4, ownerUserId: 1, name: 'Mercado', kind: 'DESPESA', active: true }]);
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);
    const reload = vi.spyOn(store, 'loadEntries').mockResolvedValue();
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[aria-label^="Detalhes da compra no cartão"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    const description = dialog.querySelector('#purchase-edit-description') as HTMLInputElement;
    description.value = 'Compra corrigida';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const saving = fixture.componentInstance.savePurchase();
    await Promise.resolve();
    http.expectOne('/api/auth/csrf').flush(null);
    await Promise.resolve();
    const request = http.expectOne(`/api/card-purchases/${cardPurchase.id}`);
    expect(request.request.body).toEqual({
      categoryId: 4, necessity: 'NEUTRA', description: 'Compra corrigida', entityId: null
    });
    request.flush({ ...cardPurchase, description: 'Compra corrigida' });
    await saving;
    fixture.detectChanges();
    expect(reload).toHaveBeenCalledWith(true);
    expect(fixture.componentInstance.editingPurchase()).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('#entry-list .notice')?.textContent)
      .toContain('Compra atualizada');
    http.verify();
  });

  it('places the compact month picker and the create action beside the list heading', () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.selectedMonth = '2026-11';
    const loadEntries = vi.spyOn(store, 'loadEntries').mockResolvedValue();
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const heading = page.querySelector('.entries-heading') as HTMLElement;
    const filter = heading.querySelector('.entries-month-filter') as HTMLElement;
    expect(heading.textContent).toContain('Lançamentos do mês');
    expect(heading.textContent).not.toContain('novembro de 2026');
    expect(heading.textContent).not.toContain('Mês de referência');
    expect(filter.getAttribute('aria-label')).toBe('Mês de referência');
    expect(filter.querySelector('.month-navigation.compact')).not.toBeNull();
    expect(filter.querySelector('#entry-month')).not.toBeNull();
    expect(heading.querySelector('#entry-create-trigger')?.textContent).toContain('Registrar lançamento');

    (filter.querySelector('button[aria-label^="Mês seguinte"]') as HTMLButtonElement).click();
    expect(store.selectedMonth).toBe('2026-12');
    expect(loadEntries).toHaveBeenCalled();
  });

  it('does not change the home month when changing the entry month', () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.selectedMonth = '2026-11';
    store.homeMonth = '2025-04';
    vi.spyOn(store, 'loadEntries').mockResolvedValue();
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    (page.querySelector('.entries-month-filter button[aria-label^="Mês seguinte"]') as HTMLButtonElement).click();
    expect(store.selectedMonth).toBe('2026-12');
    expect(store.homeMonth).toBe('2025-04');
  });

  it('opens the edit form directly from the list and shows the wallet instead of necessity', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    const today = store.currentBusinessDate();
    store.selectedMonth = today.slice(0, 7);
    store.wallets.set([wallet]);
    store.entries.set([{
      ...plainEntry, id: 21, status: 'EFETIVADO', description: 'Compra atual',
      occurredOn: today, expectedOn: null, referenceMonth: `${today.slice(0, 7)}-01`
    }]);
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const list = page.querySelector('#entry-list') as HTMLElement;
    expect(list.textContent).toContain('Conta corrente');
    expect(list.textContent).not.toContain('Não classificada');

    const dialog = await openFirstEntry(fixture);
    expect(dialog.textContent).toContain('Editar lançamento');
    expect(dialog.querySelector('#edit-wallet')).not.toBeNull();
    expect(dialog.querySelector('#edit-description')).not.toBeNull();
    expect(dialog.textContent).toContain('Cancelar lançamento');
    expect(dialog.textContent).not.toContain('Alterar entidade');
  });

  it('opens a read-only modal for a closed month', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    const previous = new Date(`${store.currentBusinessDate().slice(0, 7)}-01T12:00:00Z`);
    previous.setUTCDate(0);
    store.entries.set([{
      ...plainEntry, id: 22, status: 'EFETIVADO', description: 'Compra antiga',
      occurredOn: previous.toISOString().slice(0, 10), expectedOn: null,
      referenceMonth: `${previous.toISOString().slice(0, 7)}-01`
    }]);

    const dialog = await openFirstEntry(fixture);
    expect(dialog.textContent).toContain('mês deste lançamento já foi encerrado');
    expect(dialog.textContent).not.toContain('Cancelar lançamento');
    expect((dialog.querySelector('#edit-wallet') as HTMLSelectElement).disabled).toBe(true);
    expect((dialog.querySelector('#edit-description') as HTMLInputElement).disabled).toBe(true);
    expect((dialog.querySelector('#edit-amount') as HTMLInputElement).disabled).toBe(true);
    expect((dialog.querySelector('#edit-expected-on') as HTMLInputElement).disabled).toBe(true);
    expect(dialog.textContent).toContain('Fechar');
  });

  it('shows linked inactive wallet and category in a read-only modal', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.wallets.set([{ ...wallet, active: false }]);
    store.categories.set([
      { id: 4, ownerUserId: 1, name: 'Mercado antigo', kind: 'DESPESA', active: false }
    ]);
    store.entries.set([{ ...plainEntry, referenceMonth: '2020-01-01' }]);
    const dialog = await openFirstEntry(fixture);
    expect((dialog.querySelector('#edit-wallet') as HTMLSelectElement).selectedOptions[0].textContent)
      .toContain('Conta corrente (inativa)');
    expect((dialog.querySelector('#edit-category') as HTMLSelectElement).selectedOptions[0].textContent)
      .toContain('Mercado antigo (Despesa) (inativa)');
  });

  it('shows business validation beside the edit fields as a warning, not a red failure', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([plainEntry]);

    const dialog = await openFirstEntry(fixture);
    store.editWarning.set('A data prevista na edição deve ser do mês atual ou posterior.');
    fixture.detectChanges();
    const warning = dialog.querySelector('.entry-warning') as HTMLElement;
    expect(warning.textContent).toContain('mês atual');
    expect(warning.getAttribute('role')).toBe('alert');
    expect(dialog.querySelector('.alert')).toBeNull();
    expect(store.editExpectedOn).toBe('2099-01-31');
  });

  it('shows only card-specific fields for a credit-card purchase in the create modal', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entryPaymentMethod = 'card';
    store.cards.set([{ id: 3, ownerUserId: 1, name: 'Cartão Gold',
      institutionName: 'Banco Teste', closingDay: 28, dueDay: 5,
      creditLimit: null, defaultPaymentWalletId: null, active: true }]);
    store.categories.set([
      { id: 4, ownerUserId: 1, name: 'Mercado', kind: 'DESPESA', active: true },
      { id: 5, ownerUserId: 1, name: 'Salário', kind: 'RECEITA', active: true }
    ]);

    const dialog = await openCreate(fixture);
    expect(dialog.querySelector('#entry-wallet')).toBeNull();
    expect(dialog.querySelector('#entry-mode')).toBeNull();
    expect(dialog.querySelector('#purchase-card option')?.textContent).toContain('Selecione');
    expect(dialog.textContent).toContain('Cartão Gold (Banco Teste)');
    expect(dialog.textContent).toContain('Valor total da compra');
    expect(dialog.textContent).toContain('Parcelas (1 a 120)');
    expect(dialog.querySelector('#entry-description')?.hasAttribute('required')).toBe(false);
    expect(dialog.textContent).not.toContain('Salário (Receita)');
  });

  it('labels installment amounts and previews the total without changing the typed value', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entryPaymentMethod = 'card';
    store.purchaseInstallments = 3;

    const dialog = await openCreate(fixture);
    const mode = dialog.querySelector('#purchase-amount-mode') as HTMLSelectElement;
    expect(mode.value).toBe('total');
    mode.value = 'installment';
    mode.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Data da primeira parcela a registrar');
    expect(dialog.textContent).toContain('Parcelas a registrar');
    expect(dialog.textContent).toContain('Parcelas anteriores não serão lançadas');

    const amount = dialog.querySelector('#entry-amount') as HTMLInputElement;
    amount.value = '5000';
    amount.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(store.entryAmount).toBe(50);
    expect(dialog.textContent).toMatch(/3 parcelas de R\$\s50,00/);
    expect(dialog.textContent).toMatch(/total a registrar: R\$\s150,00/);
    expect(dialog.textContent).toContain('1/3');

    mode.value = 'total';
    mode.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(store.entryAmount).toBe(50);
    expect(dialog.textContent).toMatch(/R\$\s50,00 serão divididos em 3 parcelas/);
    expect(dialog.textContent).toContain('Data da compra');
  });

  it('closes the create modal and shows the success notice at the top of the list', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'createEntry').mockImplementation(async () => {
      store.notice.set('Lançamento registrado.');
      return true;
    });
    await openCreate(fixture);

    await fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(fixture.componentInstance.createOpen()).toBe(false);
    expect(fixture.componentInstance.entryActionNotice).toBe('Lançamento registrado.');
    expect((fixture.nativeElement as HTMLElement).querySelector('#entry-list .notice')?.textContent)
      .toContain('Lançamento registrado.');
  });

  it('keeps the create modal open with entered data when validation fails', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    const dialog = await openCreate(fixture);
    const description = dialog.querySelector('#entry-description') as HTMLInputElement;
    description.value = 'Compra a corrigir';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    await fixture.componentInstance.submit();
    fixture.detectChanges();
    expect(fixture.componentInstance.createOpen()).toBe(true);
    expect((dialog.querySelector('#entry-description') as HTMLInputElement).value)
      .toBe('Compra a corrigir');
    expect(dialog.textContent).toContain('Informe carteira, categoria, valor e data');
    expect(store.notice()).toBe('');
  });

  it('closes after a successful edit and confirms it at the top of the list', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([plainEntry]);
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);
    vi.spyOn(store, 'saveEntryEdit').mockImplementation(async () => {
      store.editingEntryId.set(null);
      store.notice.set('Lançamento atualizado.');
    });
    const dialog = await openFirstEntry(fixture);
    await fixture.componentInstance.saveEdit('single');
    fixture.detectChanges();

    expect(fixture.componentInstance.editOpen()).toBe(false);
    expect(dialog.querySelector('#edit-description')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('#entry-list .notice')?.textContent)
      .toContain('Lançamento atualizado.');
  });

  it('offers the series occurrence combo and a read-only series section inside the edit modal', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.selectedMonth = '2099-01';
    store.wallets.set([wallet]);
    store.categories.set([{ id: 4, ownerUserId: 1, name: 'Aluguel', kind: 'DESPESA', active: true }]);
    store.entries.set([entry]);
    const occurrences = [
      entry,
      { ...entry, id: 12, status: 'CANCELADO' as const, occurrenceNumber: 2,
        expectedOn: '2099-02-28', referenceMonth: '2099-02-01' }
    ];
    const fetchSeries = vi.spyOn(store, 'fetchSeries').mockResolvedValue(occurrences);

    const dialog = await openFirstEntry(fixture);
    expect(fetchSeries).toHaveBeenCalledWith(8);
    const combo = dialog.querySelector('#edit-occurrence') as HTMLSelectElement;
    expect(combo).not.toBeNull();
    expect(combo.options.length).toBe(2);

    const showSeries = [...dialog.querySelectorAll('button')]
      .find(candidate => candidate.textContent?.trim() === 'Ver série') as HTMLButtonElement;
    expect(showSeries).toBeTruthy();
    showSeries.click();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Série 8');
    expect(dialog.textContent).toContain('2 ocorrências geradas');
    expect(dialog.textContent).toContain('CANCELADO');
    expect(dialog.querySelector('.modal-series-list')).not.toBeNull();
    expect(dialog.querySelector('.series-row.current')).not.toBeNull();
  });

  it('loads the chosen occurrence into the edit form', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([entry]);
    const occurrences = [
      entry,
      { ...entry, id: 12, occurrenceNumber: 2, description: 'Aluguel reajustado',
        expectedOn: '2099-02-28', referenceMonth: '2099-02-01' }
    ];
    vi.spyOn(store, 'fetchSeries').mockResolvedValue(occurrences);

    const dialog = await openFirstEntry(fixture);
    const combo = dialog.querySelector('#edit-occurrence') as HTMLSelectElement;
    combo.selectedIndex = 1;
    combo.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(store.editingEntryId()).toBe(12);
    expect(store.editExpectedOn).toBe('2099-02-28');
    expect((dialog.querySelector('#edit-description') as HTMLInputElement).value).toBe('Aluguel reajustado');
  });

  it('preserves unsaved changes when switching occurrences is declined', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([entry]);
    vi.spyOn(store, 'fetchSeries').mockResolvedValue([
      entry, { ...entry, id: 12, occurrenceNumber: 2, expectedOn: '2099-02-28' }
    ]);
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(false);
    const dialog = await openFirstEntry(fixture);
    const description = dialog.querySelector('#edit-description') as HTMLInputElement;
    description.value = 'Aluguel ajustado';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const combo = dialog.querySelector('#edit-occurrence') as HTMLSelectElement;
    combo.selectedIndex = 1;
    combo.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(store.editingEntryId()).toBe(entry.id);
    expect(combo.selectedIndex).toBe(0);
    expect((dialog.querySelector('#edit-description') as HTMLInputElement).value)
      .toBe('Aluguel ajustado');
  });

  it('requires confirmation for each edit scope, preserving the form when declined', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([entry]);
    vi.spyOn(store, 'fetchSeries').mockResolvedValue([entry]);

    const dialog = await openFirstEntry(fixture);
    const description = dialog.querySelector('#edit-description') as HTMLInputElement;
    description.value = 'Aluguel ajustado';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const confirmation = vi.spyOn(TestBed.inject(ActionConfirmation), 'ask');
    const save = vi.spyOn(store, 'saveEntryEdit').mockResolvedValue();
    const future = [...dialog.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Salvar esta e as futuras')) as HTMLButtonElement;
    const single = [...dialog.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Salvar esta ocorrência')) as HTMLButtonElement;

    let decide!: (accepted: boolean) => void;
    confirmation.mockReturnValueOnce(new Promise(resolve => { decide = resolve; }));
    future.click();
    fixture.detectChanges();
    expect(confirmation).toHaveBeenCalledWith('Confirmar edição da série',
      expect.stringContaining('ocorrências futuras ainda previstas'), 'Salvar alterações', false);
    expect(save).not.toHaveBeenCalled();
    future.click();
    expect(confirmation).toHaveBeenCalledTimes(1);
    decide(false);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(save).not.toHaveBeenCalled();
    expect(store.editingEntryId()).toBe(entry.id);
    expect((dialog.querySelector('#edit-description') as HTMLInputElement).value).toBe('Aluguel ajustado');

    confirmation.mockResolvedValueOnce(true);
    single.click();
    await fixture.whenStable();
    expect(confirmation).toHaveBeenLastCalledWith('Confirmar edição do lançamento',
      expect.stringContaining('somente nesta ocorrência'), 'Salvar alterações', false);
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith('single');

    confirmation.mockResolvedValueOnce(true);
    future.click();
    await fixture.whenStable();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith('future');
  });

  it('cancels the open entry from the edit modal and reports it in the list', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([plainEntry]);
    vi.spyOn(store, 'cancelEntry').mockImplementation(async () => {
      store.notice.set('Lançamento cancelado.');
      store.editingEntryId.set(null);
    });

    const dialog = await openFirstEntry(fixture);
    ([...dialog.querySelectorAll('button')]
      .find(button => button.textContent?.trim() === 'Cancelar lançamento') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.editOpen()).toBe(false);
    expect(fixture.componentInstance.entryActionNotice).toBe('Lançamento cancelado.');
  });

  it('keeps the edit modal open with an error when the series cannot be loaded', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([entry]);
    vi.spyOn(store, 'fetchSeries').mockImplementation(async () => {
      store.error.set('Não foi possível consultar a série.');
      return null;
    });

    const dialog = await openFirstEntry(fixture);
    expect(dialog.textContent).toContain('Não foi possível consultar a série.');
    const showSeries = [...dialog.querySelectorAll('button')]
      .find(candidate => candidate.textContent?.trim() === 'Ver série') as HTMLButtonElement;
    showSeries.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Não foi possível carregar as ocorrências desta série.');
    expect(dialog.querySelector('.modal-series-list')).toBeNull();
    expect(showSeries.disabled).toBe(false);
  });

  it('does not offer necessity for income categories in the create modal', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.categories.set([{ id: 5, ownerUserId: 1, name: 'Salário',
      kind: 'RECEITA', active: true }]);
    store.entryCategoryId = 5;

    const dialog = await openCreate(fixture);
    expect(dialog.querySelector('#entry-necessity')).toBeNull();
    expect(dialog.querySelector('#purchase-amount-mode')).toBeNull();
  });

  it('hides the new-entity field when an existing entity is selected', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.counterparties.set([{ id: 5, ownerUserId: 1, name: 'Empregador', active: true }]);
    store.entryEntityId = 5;

    const dialog = await openCreate(fixture);
    expect(dialog.querySelector('#entry-entity')).not.toBeNull();
    expect(dialog.querySelector('#entry-new-entity')).toBeNull();
    expect(dialog.textContent).not.toContain('Ou nova entidade');
  });

  it('offers the new-entity field while the selection is "Sem entidade"', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const dialog = await openCreate(fixture);
    expect(dialog.querySelector('#entry-new-entity')).not.toBeNull();
    expect(dialog.textContent).toContain('Ou nova entidade');
  });

  it('edits the entry entity in the edit modal and keeps an inactive linked entity visible', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.selectedMonth = '2099-01';
    store.entries.set([{ ...plainEntry, entityId: 9, entityName: 'Fornecedor antigo' }]);
    store.counterparties.set([{ id: 9, ownerUserId: 1, name: 'Fornecedor antigo', active: false }]);

    const dialog = await openFirstEntry(fixture);
    expect(dialog.textContent).not.toContain('Alterar entidade');
    const select = dialog.querySelector('#edit-entity') as HTMLSelectElement;
    expect([...select.options].map(option => option.textContent?.trim())).toEqual([
      'Sem entidade', 'Fornecedor antigo'
    ]);
    expect(select.selectedIndex).toBe(1);
  });
});
