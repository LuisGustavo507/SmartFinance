import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { EntriesPage } from './pages/entries-page';
import { FinanceStore } from './finance-store';
import { vi } from 'vitest';
import { provideRouter } from '@angular/router';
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

describe('EntriesPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EntriesPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('places the compact month picker beside the list heading and changes the selected month', () => {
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

  it('keeps the list compact and offers actions in details only for an open month', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    const today = store.currentBusinessDate();
    const previous = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
    previous.setUTCDate(0);
    store.selectedMonth = today.slice(0, 7);
    store.entries.set([
      { ...entry, id: 21, status: 'EFETIVADO', description: 'Compra atual',
        occurredOn: today, expectedOn: null, referenceMonth: `${today.slice(0, 7)}-01`,
        seriesId: null },
      { ...entry, id: 22, status: 'EFETIVADO', description: 'Compra antiga',
        occurredOn: previous.toISOString().slice(0, 10), expectedOn: null,
        referenceMonth: `${previous.toISOString().slice(0, 7)}-01`, seriesId: null }
    ]);
    fixture.detectChanges();
    const rows = [...(fixture.nativeElement as HTMLElement)
      .querySelectorAll('.simple-list li')];
    const current = rows.find(row => row.textContent?.includes('Compra atual'))!;
    const closed = rows.find(row => row.textContent?.includes('Compra antiga'))!;
    expect(current.textContent).not.toContain('Editar');
    expect(current.textContent).not.toContain('Cancelar');
    (current.querySelector('.entry-row-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.querySelector('.p-dialog')?.textContent).toContain('Editar');
    expect(document.querySelector('.p-dialog')?.textContent).toContain('Cancelar lançamento');
    expect(closed.textContent).not.toContain('Editar');
  });

  it('shows closed-month details without actions', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    const previous = new Date(`${store.currentBusinessDate().slice(0, 7)}-01T12:00:00Z`);
    previous.setUTCDate(0);
    store.entries.set([{ ...entry, id: 22, status: 'EFETIVADO', description: 'Compra antiga',
      occurredOn: previous.toISOString().slice(0, 10), expectedOn: null,
      referenceMonth: `${previous.toISOString().slice(0, 7)}-01`, seriesId: null }]);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#entry-list .entry-row-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.querySelector('.p-dialog')?.textContent).toContain('mês deste lançamento já foi encerrado');
    expect(document.querySelector('.p-dialog')?.textContent).not.toContain('Cancelar lançamento');
  });

  it('shows business validation beside the edit date as a warning, not a red failure', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([entry]);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#entry-list .entry-row-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const edit = [...document.querySelectorAll('.p-dialog button')]
      .find(button => button.textContent?.trim() === 'Editar') as HTMLButtonElement;
    edit.click();
    fixture.detectChanges();
    store.editWarning.set('A data prevista na edição deve ser do mês atual ou posterior.');
    fixture.detectChanges();
    const warning = document.querySelector('.p-dialog .entry-warning') as HTMLElement;
    expect(warning.textContent).toContain('mês atual');
    expect(warning.getAttribute('role')).toBe('alert');
    expect(document.querySelector('.p-dialog .alert')).toBeNull();
    expect(store.editExpectedOn).toBe('2099-01-31');
  });

  it('shows only card-specific fields for a credit-card purchase', async () => {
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
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('#entry-wallet')).toBeNull();
    expect(page.querySelector('#entry-mode')).toBeNull();
    expect(page.querySelector('#purchase-card option')?.textContent).toContain('Selecione');
    expect(page.textContent).toContain('Cartão Gold (Banco Teste)');
    expect(page.textContent).toContain('Valor total da compra');
    expect(page.textContent).toContain('Parcelas (1 a 120)');
    expect(page.querySelector('#entry-description')?.hasAttribute('required')).toBe(false);
    expect(page.textContent).not.toContain('Salário (Receita)');
  });

  it('labels installment amounts and previews the total without changing the typed value', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entryPaymentMethod = 'card';
    store.purchaseInstallments = 3;
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const mode = page.querySelector('#purchase-amount-mode') as HTMLSelectElement;
    expect(mode.value).toBe('total');
    mode.value = 'installment';
    mode.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(page.textContent).toContain('Data da primeira parcela a registrar');
    expect(page.textContent).toContain('Parcelas a registrar');
    expect(page.textContent).toContain('Parcelas anteriores não serão lançadas');

    const amount = page.querySelector('#entry-amount') as HTMLInputElement;
    amount.value = '5000';
    amount.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(store.entryAmount).toBe(50);
    expect(page.textContent).toMatch(/3 parcelas de R\$\s50,00/);
    expect(page.textContent).toMatch(/total a registrar: R\$\s150,00/);
    expect(page.textContent).toContain('1/3');

    mode.value = 'total';
    mode.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(store.entryAmount).toBe(50);
    expect(page.textContent).toMatch(/R\$\s50,00 serão divididos em 3 parcelas/);
    expect(page.textContent).toContain('Data da compra');
  });

  it('keeps only the month and list and opens series and editing from details', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.selectedMonth = '2099-01';
    store.wallets.set([{ id: 3, ownerUserId: 1, name: 'Dinheiro', initialBalance: 0,
      estimatedBalance: 0, initialBalanceDate: '2026-01-01', active: true, type: 'CARTEIRA_DINHEIRO' as const, institutionName: null }]);
    store.categories.set([{ id: 4, ownerUserId: 1, name: 'Aluguel', kind: 'DESPESA', active: true }]);
    store.entryCategoryId = 4;
    store.entries.set([entry]);
    store.monthlySummary.set({
      month: '2099-01-01', realizedIncome: 0, realizedExpenses: 0, realizedResult: 0,
      plannedIncome: 0, plannedExpenses: 40, projectedResult: -40,
      necessityTotals: [
        { necessity: 'NECESSARIA', realizedExpenses: 0, plannedExpenses: 40 },
        { necessity: null, realizedExpenses: 5, plannedExpenses: 0 }
      ],
      categoryTotals: [
        { categoryId: 4, categoryName: 'Aluguel', kind: 'DESPESA',
          realizedIncome: 0, realizedExpenses: 10, plannedIncome: 0, plannedExpenses: 40 },
        { categoryId: 9, categoryName: 'Salário', kind: 'RECEITA',
          realizedIncome: 90, realizedExpenses: 0, plannedIncome: 0, plannedExpenses: 0 }
      ]
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Lançamentos');
    expect(compiled.querySelectorAll('#entry-mode option')).toHaveLength(3);
    expect(compiled.textContent).toContain('série 1/3');
    expect(compiled.textContent).toContain('Não classificada');
    expect(compiled.textContent).not.toContain('Despesas por necessidade');
    expect(compiled.textContent).not.toContain('Por categoria');
    expect(compiled.querySelector('#entity-filter')).toBeNull();
    expect(compiled.textContent).toContain('Aluguel');
    expect(compiled.querySelector('#entry-necessity')).not.toBeNull();
    expect(compiled.textContent).not.toContain('Resumo de janeiro de 2099');
    expect(compiled.textContent).toMatch(/R\$\s40,00/);

    const occurrences = [
      entry,
      { ...entry, id: 12, status: 'CANCELADO' as const, occurrenceNumber: 2,
        expectedOn: '2099-02-28', referenceMonth: '2099-02-01' }
    ];
    const fetchSeries = vi.spyOn(store, 'fetchSeries').mockResolvedValue(occurrences);
    (compiled.querySelector('#entry-list .entry-row-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const button = [...document.querySelectorAll('.p-dialog button')]
      .find(candidate => candidate.textContent?.includes('Ver série')) as HTMLButtonElement;
    button.click();
    expect(fetchSeries).toHaveBeenCalledWith(8);
    await fixture.whenStable();
    fixture.detectChanges();

    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('Série 8');
    expect(dialog.textContent).toContain('2 ocorrências geradas');
    expect(dialog.textContent).toContain('CANCELADO');
    expect(compiled.querySelector('#series-details')).toBeNull();
    expect(dialog.querySelector('.modal-series-list')).not.toBeNull();
    (dialog.querySelector('.modal-series-list .entry-row-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Voltar à série');
    const edit = [...document.querySelectorAll('.p-dialog button')]
      .find(candidate => candidate.textContent?.trim() === 'Editar') as HTMLButtonElement;
    edit.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(store.editDescription).toBe('Aluguel');
    expect((document.querySelector('#edit-description') as HTMLInputElement).value)
      .toBe('Aluguel');
    expect(store.editExpectedOn).toBe('2099-01-31');
    expect((document.querySelector('#edit-necessity') as HTMLSelectElement).value)
      .toContain('null');

    const confirmation = vi.spyOn(TestBed.inject(ActionConfirmation), 'ask')
      .mockResolvedValue(true);
    const saveFuture = vi.spyOn(store, 'saveEntryEdit').mockResolvedValue(undefined);
    const futureButton = [...document.querySelectorAll('.p-dialog button')]
      .find(candidate => candidate.textContent?.includes('Salvar esta e as futuras')) as HTMLButtonElement;
    expect(futureButton).toBeTruthy();
    futureButton.click();
    await fixture.whenStable();
    expect(confirmation).toHaveBeenCalledWith('Confirmar edição da série',
      expect.stringContaining('ocorrências futuras ainda previstas'), 'Salvar alterações', false);
    expect(saveFuture).toHaveBeenCalledWith('future');

    const closeEdit = [...document.querySelectorAll('.p-dialog button')]
      .find(candidate => candidate.textContent?.includes('Voltar')) as HTMLButtonElement;
    closeEdit.click();
    fixture.detectChanges();
    expect(document.querySelector('#edit-description')).toBeNull();

    const backToSeries = [...dialog.querySelectorAll('button')]
      .find(candidate => candidate.textContent?.trim() === 'Voltar à série') as HTMLButtonElement;
    backToSeries.click();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('2 ocorrências geradas');
    const backToEntry = [...dialog.querySelectorAll('button')]
      .find(candidate => candidate.textContent?.trim() === 'Voltar ao lançamento') as HTMLButtonElement;
    backToEntry.click();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('31/01/2099');
    expect(dialog.textContent).not.toContain('28/02/2099');
    expect(compiled.querySelector('#series-details')).toBeNull();
  });

  it('requires confirmation for each edit scope, preserving the form when declined', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([entry]);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#entry-list .entry-row-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    ([...document.querySelectorAll('.p-dialog button')]
      .find(button => button.textContent?.trim() === 'Editar') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const description = document.querySelector('#edit-description') as HTMLInputElement;
    description.value = 'Aluguel ajustado';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const confirmation = vi.spyOn(TestBed.inject(ActionConfirmation), 'ask');
    const save = vi.spyOn(store, 'saveEntryEdit').mockResolvedValue();
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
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

  it('keeps the details open with an error when the series cannot be loaded', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.entries.set([entry]);
    vi.spyOn(store, 'fetchSeries').mockImplementation(async () => {
      store.error.set('Não foi possível consultar a série.');
      return null;
    });
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#entry-list .entry-row-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    const showSeries = [...dialog.querySelectorAll('button')]
      .find(candidate => candidate.textContent?.trim() === 'Ver série') as HTMLButtonElement;
    showSeries.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dialog.textContent).toContain('Não foi possível consultar a série.');
    expect(dialog.querySelector('.modal-series-list')).toBeNull();
    expect(showSeries.disabled).toBe(false);
  });

  it('does not offer necessity for income categories', () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.categories.set([{ id: 5, ownerUserId: 1, name: 'Salário',
      kind: 'RECEITA', active: true }]);
    store.entryCategoryId = 5;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#entry-necessity')).toBeNull();
    expect(fixture.nativeElement.querySelector('#purchase-amount-mode')).toBeNull();
  });

  it('hides the new-entity field when an existing entity is selected', () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.counterparties.set([{ id: 5, ownerUserId: 1, name: 'Empregador', active: true }]);
    store.entryEntityId = 5;
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('#entry-entity')).not.toBeNull();
    expect(page.querySelector('#entry-new-entity')).toBeNull();
    expect(page.textContent).not.toContain('Ou nova entidade');
  });

  it('offers the new-entity field while the selection is "Sem entidade"', () => {
    const fixture = TestBed.createComponent(EntriesPage);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('#entry-new-entity')).not.toBeNull();
    expect(page.textContent).toContain('Ou nova entidade');
  });

  it('edits the entry entity in a dialog and keeps an inactive linked entity visible', async () => {
    const fixture = TestBed.createComponent(EntriesPage);
    const store = TestBed.inject(FinanceStore);
    store.selectedMonth = '2099-01';
    store.entries.set([{ ...entry, entityId: 9, entityName: 'Fornecedor antigo' }]);
    store.counterparties.set([{ id: 9, ownerUserId: 1, name: 'Fornecedor antigo', active: false }]);
    fixture.detectChanges();
    await fixture.whenStable();

    const page = fixture.nativeElement as HTMLElement;
    (page.querySelector('#entry-list .entry-row-trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const trigger = [...document.querySelectorAll('.p-dialog button')]
      .find(button => button.textContent?.trim() === 'Alterar entidade') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(store.editingEntryEntityId).toBe(11);
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('Entidade do lançamento');
    const select = document.querySelector('#entry-entity-edit') as HTMLSelectElement;
    expect([...select.options].map(option => option.textContent)).toEqual([
      'Sem entidade', 'Fornecedor antigo (inativa)'
    ]);
    expect(select.selectedIndex).toBe(1);
  });
});
