import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { Api, CardInstallment, CardPurchase, CardStatement, Necessity, ReversalCredit } from '../api';
import { ActionConfirmation } from '../action-confirmation';
import { FinanceStore } from '../finance-store';
import { money, monthLabel, shortDate } from '../format';
import { DateField } from '../date-field';
import { MonthNavigation } from '../month-navigation';
import { MaintenanceDialog } from '../maintenance-dialog';

interface InstallmentMenu {
  installment: CardInstallment;
  x: number;
  y: number;
}

@Component({
  selector: 'app-statements-page',
  imports: [FormsModule, RouterLink, ButtonModule, CardModule, InputTextModule,
    DateField, MonthNavigation, MaintenanceDialog],
  templateUrl: './statements-page.html',
  styleUrl: './statements-page.css'
})
export class StatementsPage implements OnInit {
  readonly store = inject(FinanceStore);
  private readonly api = inject(Api);
  private readonly confirmation = inject(ActionConfirmation);
  readonly money = money;
  readonly monthLabel = monthLabel;
  readonly shortDate = shortDate;
  readonly editingPurchase = signal<CardPurchase | null>(null);
  readonly purchaseLoading = signal(false);
  readonly contextMenu = signal<InstallmentMenu | null>(null);
  private contextTrigger: HTMLElement | null = null;
  private purchaseRequest = 0;
  purchaseCategoryId: number | null = null;
  purchaseNecessity: Necessity | null = null;
  purchaseDescription = '';
  purchaseEntityId: number | null = null;

  ngOnInit(): void {
    this.cardChanged();
    void this.store.loadCards();
  }

  selectedStatement(): CardStatement | undefined {
    return this.store.cardStatements().find(statement =>
      statement.cardId === this.store.statementCardId &&
      statement.referenceMonth === this.store.statementMonth);
  }

  institutionName(cardId: number): string | null {
    return this.store.cards().find(card => card.id === cardId)?.institutionName ?? null;
  }

  activeInstallments(statement: CardStatement): CardInstallment[] {
    return statement.installments.filter(installment => installment.status === 'ATIVA');
  }

  historicalInstallments(statement: CardStatement): CardInstallment[] {
    return statement.installments.filter(installment => installment.status !== 'ATIVA');
  }

  selectedCardCredits(): ReversalCredit[] {
    return this.store.cardCredits().filter(credit => credit.cardId === this.store.statementCardId);
  }

  cardChanged(): void {
    this.store.paymentStatementId = null;
    this.closePurchase();
    this.closeContextMenu(false);
  }

  async openInstallment(installment: CardInstallment, trigger?: EventTarget | null): Promise<void> {
    if (this.store.busy() || this.purchaseLoading()) return;
    if (trigger instanceof HTMLElement) trigger.focus();
    this.store.error.set('');
    const request = ++this.purchaseRequest;
    this.purchaseLoading.set(true);
    try {
      const purchase = await firstValueFrom(this.api.cardPurchase(installment.purchaseId));
      if (request !== this.purchaseRequest) return;
      this.purchaseCategoryId = purchase.categoryId;
      this.purchaseNecessity = purchase.necessity;
      this.purchaseDescription = purchase.description;
      this.purchaseEntityId = purchase.entityId;
      this.editingPurchase.set(purchase);
    } catch {
      if (request === this.purchaseRequest) {
        this.store.error.set('Não foi possível carregar a compra. Tente novamente.');
      }
    } finally {
      if (request === this.purchaseRequest) this.purchaseLoading.set(false);
    }
  }

  closePurchase(): void {
    ++this.purchaseRequest;
    this.purchaseLoading.set(false);
    this.editingPurchase.set(null);
  }

  purchaseEditable(purchase: CardPurchase): boolean {
    return purchase.status === 'ATIVA' && purchase.installments.length > 0
      && purchase.installments.every(installment => installment.status === 'ATIVA'
        && (installment.statementStatus === 'ABERTA' || installment.statementStatus === 'PROJETADA'));
  }

  readonly purchaseDirty = (): boolean => {
    const purchase = this.editingPurchase();
    return !!purchase && (this.purchaseCategoryId !== purchase.categoryId
      || this.purchaseNecessity !== purchase.necessity
      || this.purchaseDescription !== purchase.description
      || this.purchaseEntityId !== purchase.entityId);
  };

  async savePurchase(): Promise<void> {
    const purchase = this.editingPurchase();
    if (!purchase || this.store.busy() || !this.purchaseDirty()) return;
    const editable = this.purchaseEditable(purchase);
    if (editable && (this.purchaseCategoryId === null || this.purchaseNecessity === null)) {
      this.store.error.set('Selecione categoria e necessidade.');
      return;
    }
    if (!editable && this.purchaseEntityId === purchase.entityId) return;
    const confirmed = await this.confirmation.ask('Confirmar edição da compra',
      `Salvar alterações em “${purchase.description || 'Sem descrição'}” para a compra inteira?`,
      'Salvar alterações', false);
    if (!confirmed || this.editingPurchase()?.id !== purchase.id || this.store.busy()) return;
    this.store.busy.set(true);
    this.store.error.set('');
    let saved = false;
    try {
      await firstValueFrom(this.api.csrf());
      if (editable) {
        await firstValueFrom(this.api.updateCardPurchase(purchase.id, {
          categoryId: this.purchaseCategoryId!, necessity: this.purchaseNecessity!,
          description: this.purchaseDescription, entityId: this.purchaseEntityId
        }));
      } else {
        await firstValueFrom(this.api.updateCardPurchaseEntity(purchase.id, this.purchaseEntityId));
      }
      saved = true;
      this.closePurchase();
      await this.store.loadCards();
      this.store.notice.set('Compra atualizada.');
    } catch (error) {
      if (saved) {
        this.store.notice.set('Compra atualizada, mas não foi possível recarregar a fatura. Tente novamente.');
      } else if (error instanceof HttpErrorResponse && error.status === 409) {
        this.store.error.set('Uma fatura desta compra foi encerrada. Recarregue o mês; apenas a entidade pode ser alterada.');
      } else {
        this.store.error.set('Não foi possível atualizar a compra. Confira os dados e tente novamente.');
      }
    } finally {
      this.store.busy.set(false);
    }
  }

  openContextMenu(event: MouseEvent, installment: CardInstallment, trigger: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.store.busy() || installment.status !== 'ATIVA') return;
    this.showContextMenu(installment, event.clientX, event.clientY, trigger);
  }

  openActions(event: Event, installment: CardInstallment, trigger: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.store.busy() || installment.status !== 'ATIVA') return;
    const rect = trigger.getBoundingClientRect();
    this.showContextMenu(installment, rect.left, rect.bottom + 4, trigger);
  }

  rowKeydown(event: KeyboardEvent, installment: CardInstallment, trigger: HTMLElement): void {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    if (this.store.busy() || installment.status !== 'ATIVA') return;
    const rect = trigger.getBoundingClientRect();
    this.showContextMenu(installment, rect.left, rect.bottom + 4, trigger);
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
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      this.closeContextMenu();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.contextMenu() &&
      !(event.target instanceof Element && event.target.closest('.statement-context-menu'))) {
      this.closeContextMenu(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeContextMenu();
  }

  @HostListener('window:resize')
  @HostListener('window:scroll')
  onViewportChange(): void {
    this.closeContextMenu(false);
  }

  private showContextMenu(installment: CardInstallment, x: number, y: number,
                          trigger: HTMLElement): void {
    const margin = 8;
    this.contextTrigger = trigger;
    this.contextMenu.set({
      installment, x: Math.max(margin, Math.min(x, window.innerWidth - 240 - margin)),
      y: Math.max(margin, Math.min(y, window.innerHeight - 52 - margin))
    });
    queueMicrotask(() => {
      document.querySelector<HTMLElement>('.statement-context-menu [role="menuitem"]')?.focus();
    });
  }

  async reversePurchase(installment: CardInstallment): Promise<void> {
    this.closeContextMenu(false);
    this.store.notice.set('');
    await this.store.reverseCardPurchase(installment.purchaseId);
  }

  changeMonth(month: string): void {
    this.store.statementMonth = month;
    this.loadStatements();
  }

  loadStatements(): void {
    this.cardChanged();
    void this.store.loadCards();
  }

  statusLabel(status: CardStatement['status']): string {
    switch (status) {
      case 'PROJETADA': return 'Projetada';
      case 'ABERTA': return 'Aberta';
      case 'FECHADA': return 'Fechada';
      case 'PAGA': return 'Paga';
      case 'ATRASADA': return 'Atrasada';
    }
  }
}
