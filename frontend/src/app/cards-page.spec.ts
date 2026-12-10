import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { CardsPage } from './pages/cards-page';
import { FinanceStore } from './finance-store';
import { ActionConfirmation } from './action-confirmation';
import { vi } from 'vitest';
import { provideRouter } from '@angular/router';

const card = {
  id: 3, ownerUserId: 1, name: 'Cartão Gold', institutionName: 'Banco Teste',
  closingDay: 28, dueDay: 5, creditLimit: 5000, defaultPaymentWalletId: null, active: true
};

function buttonWithText(root: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll('button')]
    .find(button => button.textContent?.trim() === text) as HTMLButtonElement | undefined;
}

function row(fixture: ComponentFixture<CardsPage>): HTMLButtonElement {
  return (fixture.nativeElement as HTMLElement)
    .querySelector('.card-row-trigger') as HTMLButtonElement;
}

async function render(fixture: ComponentFixture<CardsPage>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

async function openContextMenu(fixture: ComponentFixture<CardsPage>): Promise<HTMLElement | null> {
  row(fixture).dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, clientX: 20, clientY: 20 }));
  await render(fixture);
  return document.querySelector<HTMLElement>('.card-context-menu');
}

describe('CardsPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CardsPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  it('lists cards in a single full-width card with row-based management', async () => {
    const store = TestBed.inject(FinanceStore);
    const loadCatalog = vi.spyOn(store, 'loadCardCatalog').mockResolvedValue(undefined);
    store.institutions.set([
      { id: 1, code: 'BANCO_TESTE', name: 'Banco Teste', active: true },
      { id: 2, code: 'OUTRA', name: 'Outra instituição', active: true }
    ]);
    store.cards.set([card]);

    const fixture = TestBed.createComponent(CardsPage);
    await render(fixture);
    const compiled = fixture.nativeElement as HTMLElement;

    expect(loadCatalog).toHaveBeenCalled();
    expect(compiled.querySelector('h1')?.textContent).toContain('Cartões');
    expect(compiled.querySelector('.page-subtitle')).toBeNull();
    expect(compiled.textContent).not.toContain('Novo cartão');
    expect(compiled.querySelector('#card-name')).toBeNull();
    expect(compiled.querySelector('#card-create-trigger')).not.toBeNull();
    expect(compiled.querySelector('.pi-pencil')).toBeNull();
    expect(compiled.textContent).toContain('Cartão Gold');
    expect(compiled.textContent).not.toContain('Fatura Cartão Gold');

    const rowButton = row(fixture);
    expect(rowButton.getAttribute('aria-label')).toContain('Gerenciar cartão: Cartão Gold');
    rowButton.click();
    await render(fixture);

    expect((document.querySelector('#edit-card-name') as HTMLInputElement).value).toBe('Cartão Gold');
    expect((document.querySelector('#edit-card-institution') as HTMLSelectElement).value)
      .toBe('Banco Teste');
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('Salvar cartão');
    expect(dialog.textContent).not.toContain('Desativar');
  });

  it('registers a card from the modal opened by the header action', async () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCardCatalog').mockResolvedValue(undefined);
    const createCard = vi.spyOn(store, 'createCard').mockResolvedValue(true);
    store.institutions.set([
      { id: 1, code: 'BANCO_TESTE', name: 'Banco Teste', active: true }
    ]);

    const fixture = TestBed.createComponent(CardsPage);
    await render(fixture);
    const page = fixture.componentInstance;

    buttonWithText(fixture.nativeElement as HTMLElement, 'Cadastrar cartão')!.click();
    await render(fixture);

    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('Cadastrar cartão');
    expect(dialog.querySelector('#card-name')).not.toBeNull();
    const select = dialog.querySelector('#card-institution') as HTMLSelectElement;
    expect([...select.options].map(option => option.value)).toContain('Banco Teste');

    const name = dialog.querySelector('#card-name') as HTMLInputElement;
    name.value = 'Cartão Novo';
    name.dispatchEvent(new Event('input'));
    select.value = 'Banco Teste';
    select.dispatchEvent(new Event('change'));
    await render(fixture);
    buttonWithText(dialog, 'Cadastrar cartão')!.click();
    await render(fixture);

    expect(createCard).toHaveBeenCalled();
    expect(page.createOpen()).toBe(false);
  });

  it('asks for the institution name only when the card uses OUTRA', async () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCardCatalog').mockResolvedValue(undefined);
    store.institutions.set([
      { id: 1, code: 'BANCO_TESTE', name: 'Banco Teste', active: true },
      { id: 2, code: 'OUTRA', name: 'Outra instituição', active: true }
    ]);
    const fixture = TestBed.createComponent(CardsPage);
    await render(fixture);
    buttonWithText(fixture.nativeElement as HTMLElement, 'Cadastrar cartão')!.click();
    await render(fixture);

    const select = document.querySelector('#card-institution') as HTMLSelectElement;
    select.value = 'OUTRA';
    select.dispatchEvent(new Event('change'));
    await render(fixture);

    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    const otherName = dialog.querySelector('#card-institution-name') as HTMLInputElement;
    expect(otherName).not.toBeNull();
    otherName.value = 'Banco Novo';
    otherName.dispatchEvent(new Event('input'));
    await render(fixture);
    expect(store.cardInstitution).toBe('Banco Novo');
  });

  it('shows an empty card catalog and a retry when loading fails', async () => {
    const store = TestBed.inject(FinanceStore);
    const loadCatalog = vi.spyOn(store, 'loadCardCatalog').mockResolvedValue(undefined);
    const fixture = TestBed.createComponent(CardsPage);
    await render(fixture);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Nenhum cartão cadastrado');
    store.cardsLoadFailed.set(true);
    fixture.detectChanges();
    expect(compiled.textContent).toContain('Não foi possível carregar os cartões.');
    const retry = [...compiled.querySelectorAll('button')]
      .find(candidate => candidate.textContent?.includes('Tentar novamente')) as HTMLButtonElement;
    retry.click();
    expect(loadCatalog).toHaveBeenCalledTimes(2);
  });

  it('offers deactivation in a red context menu and confirms before applying it', async () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCardCatalog').mockResolvedValue(undefined);
    store.cards.set([card]);
    const setActive = vi.spyOn(store, 'setCardActive').mockResolvedValue(undefined);
    const ask = vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CardsPage);
    await render(fixture);

    const menu = await openContextMenu(fixture);
    const item = menu?.querySelector('[role="menuitem"]') as HTMLButtonElement;
    expect(item.textContent).toContain('Desativar cartão');
    expect(item.classList.contains('danger')).toBe(true);

    item.click();
    await render(fixture);

    expect(ask).toHaveBeenCalledWith('Desativar cartão',
      expect.stringContaining('Cartão Gold'), 'Desativar cartão');
    expect(setActive).toHaveBeenCalledWith(card, false);
    expect(document.querySelector('.card-context-menu')).toBeNull();
  });

  it('keeps the card active when deactivation is cancelled', async () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCardCatalog').mockResolvedValue(undefined);
    store.cards.set([card]);
    const setActive = vi.spyOn(store, 'setCardActive').mockResolvedValue(undefined);
    vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(false);

    const fixture = TestBed.createComponent(CardsPage);
    await render(fixture);

    (await openContextMenu(fixture))!.querySelector<HTMLButtonElement>('[role="menuitem"]')!.click();
    await render(fixture);

    expect(setActive).not.toHaveBeenCalled();
  });

  it('offers reactivation for inactive cards without the danger styling', async () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCardCatalog').mockResolvedValue(undefined);
    store.cards.set([{ ...card, active: false }]);
    const setActive = vi.spyOn(store, 'setCardActive').mockResolvedValue(undefined);
    const ask = vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CardsPage);
    await render(fixture);

    const menu = await openContextMenu(fixture);
    const item = menu?.querySelector('[role="menuitem"]') as HTMLButtonElement;
    expect(item.textContent).toContain('Reativar cartão');
    expect(item.classList.contains('danger')).toBe(false);

    item.click();
    await render(fixture);

    expect(ask).not.toHaveBeenCalled();
    expect(setActive).toHaveBeenCalledWith({ ...card, active: false }, true);
  });

  it('requires confirmation before discarding edits in the card dialog', async () => {
    const store = TestBed.inject(FinanceStore);
    vi.spyOn(store, 'loadCardCatalog').mockResolvedValue(undefined);
    store.cards.set([card]);
    const ask = vi.spyOn(TestBed.inject(ActionConfirmation), 'ask').mockResolvedValue(false);
    const fixture = TestBed.createComponent(CardsPage);
    await render(fixture);
    const page = fixture.componentInstance;

    row(fixture).click();
    await render(fixture);
    const name = document.querySelector('#edit-card-name') as HTMLInputElement;
    name.value = 'Outro nome';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(page.cardDirty()).toBe(true);
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    const cancel = buttonWithText(dialog, 'Cancelar')!;
    cancel.click();
    await render(fixture);

    expect(store.editingCardId).toBe(3);
    expect(ask).toHaveBeenCalledWith('Descartar alterações',
      'Descartar as alterações não salvas?', 'Descartar');
  });
});
