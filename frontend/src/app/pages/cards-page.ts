import { Component, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { FinanceStore } from '../finance-store';
import { CreditCard } from '../api';
import { ActionConfirmation } from '../action-confirmation';
import { MaintenanceDialog } from '../maintenance-dialog';
import { MoneyField } from '../money-field';

interface ContextMenuState {
  card: CreditCard;
  x: number;
  y: number;
}

@Component({
  selector: 'app-cards-page',
  imports: [
    FormsModule, ButtonModule, CardModule, InputNumberModule, InputTextModule,
    MaintenanceDialog, MoneyField
  ],
  templateUrl: './cards-page.html',
  styleUrl: './cards-page.css'
})
export class CardsPage implements OnInit {
  readonly store = inject(FinanceStore);
  private readonly confirmation = inject(ActionConfirmation);

  readonly createOpen = signal(false);
  readonly contextMenu = signal<ContextMenuState | null>(null);

  private contextTrigger: HTMLElement | null = null;

  ngOnInit(): void {
    void this.store.loadCardCatalog();
  }

  openCreate(): void {
    if (this.store.busy()) return;
    this.store.error.set('');
    this.store.notice.set('');
    this.resetCreateFields();
    this.createOpen.set(true);
  }

  closeCreate(): void {
    this.createOpen.set(false);
  }

  createDisabled(): boolean {
    return this.store.busy() || !this.store.cardName.trim()
      || !this.store.cardInstitution.trim()
      || this.store.cardClosingDay === null || this.store.cardDueDay === null;
  }

  async submitCreate(): Promise<void> {
    if (this.store.busy()) return;
    const created = await this.store.createCard();
    if (created) this.createOpen.set(false);
  }

  editedCard(): CreditCard | undefined {
    return this.store.cards().find(card => card.id === this.store.editingCardId);
  }

  readonly cardDirty = (): boolean => {
    const card = this.editedCard();
    return !!card && (this.store.editingCardName.trim() !== card.name ||
      this.store.editingCardInstitution !== (card.institutionName ?? '') ||
      this.store.editingClosingDay !== card.closingDay ||
      this.store.editingDueDay !== card.dueDay ||
      this.store.editingCardLimit !== card.creditLimit ||
      this.store.editingCardWalletId !== card.defaultPaymentWalletId);
  };

  rowAriaLabel(card: CreditCard): string {
    return `Gerenciar cartão: ${card.name}`
      + (card.institutionName ? `, ${card.institutionName}` : '')
      + `, fecha ${card.closingDay}, vence ${card.dueDay}`
      + (card.active ? '' : ', inativo');
  }

  openEditor(card: CreditCard): void {
    this.closeContextMenu(false);
    if (this.store.busy()) return;
    this.store.error.set('');
    this.store.notice.set('');
    this.store.beginCardEdit(card);
  }

  closeEditor(): void {
    this.store.editingCardId = null;
  }

  async saveCard(): Promise<void> {
    await this.store.updateCard();
  }

  async toggleActive(card: CreditCard): Promise<void> {
    this.closeContextMenu();
    if (this.store.busy()) return;
    if (card.active) {
      if (!await this.confirmation.ask('Desativar cartão',
        `Desativar o cartão “${card.name}”? Ele deixará de estar disponível`
          + ' para novos lançamentos e compras.',
        'Desativar cartão')) return;
      if (this.store.busy()) return;
    }
    await this.store.setCardActive(card, !card.active);
  }

  openContextMenu(event: MouseEvent, card: CreditCard, trigger: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.store.busy()) {
      this.closeContextMenu(false);
      return;
    }
    this.showContextMenu(card, event.clientX, event.clientY, trigger);
  }

  openActions(event: Event, card: CreditCard, trigger: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.store.busy()) return;
    const rect = trigger.getBoundingClientRect();
    this.showContextMenu(card, rect.left, rect.bottom + 4, trigger);
  }

  rowKeydown(event: KeyboardEvent, card: CreditCard, trigger: HTMLElement): void {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    if (this.store.busy()) return;
    const rect = trigger.getBoundingClientRect();
    this.showContextMenu(card, rect.left, rect.bottom + 4, trigger);
  }

  closeContextMenu(restoreFocus = true): void {
    if (!this.contextMenu()) return;
    const trigger = this.contextTrigger;
    this.contextMenu.set(null);
    this.contextTrigger = null;
    if (restoreFocus && trigger?.isConnected) trigger.focus();
  }

  menuKeydown(event: KeyboardEvent): void {
    const menu = event.currentTarget as HTMLElement;
    const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closeContextMenu();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(index < 0 ? 0 : index + 1) % items.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index < 0 ? items.length - 1 : index - 1 + items.length) % items.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      this.closeContextMenu();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.contextMenu()) return;
    if (event.target instanceof Element && event.target.closest('.card-context-menu')) return;
    this.closeContextMenu(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.contextMenu()) this.closeContextMenu();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.closeContextMenu(false);
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    this.closeContextMenu(false);
  }

  private resetCreateFields(): void {
    this.store.cardName = '';
    this.store.cardInstitutionChoice = '';
    this.store.cardInstitutionName = '';
    this.store.cardClosingDay = 28;
    this.store.cardDueDay = 5;
    this.store.cardLimit = null;
    this.store.cardDefaultWalletId = null;
  }

  private showContextMenu(card: CreditCard, x: number, y: number,
                          trigger: HTMLElement): void {
    const margin = 8;
    const width = 240;
    const height = 52;
    const left = Math.max(margin, Math.min(x, window.innerWidth - width - margin));
    const top = Math.max(margin, Math.min(y, window.innerHeight - height - margin));
    this.contextTrigger = trigger;
    this.contextMenu.set({ card, x: left, y: top });
    queueMicrotask(() => {
      document.querySelector<HTMLElement>('.card-context-menu [role="menuitem"]')?.focus();
    });
  }
}
