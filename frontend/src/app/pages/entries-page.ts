import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { FinanceStore } from '../finance-store';
import { Api, CardPurchase, Entry, Necessity } from '../api';
import { money, monthLabel, necessityLabel, shortDate } from '../format';
import { DateField } from '../date-field';
import { MaintenanceDialog } from '../maintenance-dialog';
import { MoneyField } from '../money-field';
import { MonthNavigation } from '../month-navigation';
import { ActionConfirmation } from '../action-confirmation';

@Component({
  selector: 'app-entries-page',
  imports: [
    FormsModule, RouterLink, ButtonModule, CardModule, InputNumberModule, InputTextModule,
    DateField, MaintenanceDialog, MoneyField, MonthNavigation
  ],
  templateUrl: './entries-page.html',
  styleUrl: './entries-page.css'
})
export class EntriesPage implements OnInit {
  readonly store = inject(FinanceStore);
  private readonly confirmation = inject(ActionConfirmation);
  private readonly api = inject(Api);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly money = money;
  readonly monthLabel = monthLabel;
  readonly shortDate = shortDate;
  readonly necessityLabel = necessityLabel;
  readonly numberIsInteger = Number.isInteger;
  attempted = false;
  readonly createOpen = signal(false);
  readonly editOpen = signal(false);
  readonly selectedEntryId = signal<number | null>(null);
  readonly editingEntry = signal<Entry | null>(null);
  readonly editingPurchase = signal<CardPurchase | null>(null);
  purchaseCategoryId: number | null = null;
  purchaseNecessity: Necessity | null = null;
  purchaseDescription = '';
  purchaseEntityId: number | null = null;
  readonly modalSeries = signal<Entry[]>([]);
  readonly seriesOpen = signal(false);
  readonly seriesLoading = signal(false);
  readonly confirmingEdit = signal(false);
  private seriesRequest = 0;
  occurrenceSelection: number | null = null;
  entryActionNotice = '';

  ngOnInit(): void {
    if (this.store.ready()) void this.store.loadEntries(true);
    const newEntry = this.route.snapshot.queryParamMap.get('novo');
    if (newEntry === 'carteira' || newEntry === 'cartao') {
      this.store.entryPaymentMethod = newEntry === 'cartao' ? 'card' : 'wallet';
      if (newEntry === 'cartao') this.paymentChanged();
      this.openCreate();
      void this.router.navigate([], {
        relativeTo: this.route, queryParams: { novo: null },
        queryParamsHandling: 'merge', replaceUrl: true
      });
    }
  }

  changeMonth(month: string): void {
    this.closeEdit();
    this.closePurchase();
    this.createOpen.set(false);
    this.entryActionNotice = '';
    this.store.selectedMonth = month;
    void this.store.loadEntries(true);
  }

  walletName(id: number): string {
    return this.store.wallets().find(wallet => wallet.id === id)?.name ?? 'Conta não encontrada';
  }

  monthRows(): (Entry | CardPurchase)[] {
    return [...this.store.entries(), ...this.store.monthPurchases()]
      .sort((a, b) => {
        const dateA = 'purchasedOn' in a ? a.purchasedOn : (a.occurredOn ?? a.expectedOn ?? '');
        const dateB = 'purchasedOn' in b ? b.purchasedOn : (b.occurredOn ?? b.expectedOn ?? '');
        return dateB.localeCompare(dateA) || b.id - a.id;
      });
  }

  isPurchase(row: Entry | CardPurchase): row is CardPurchase {
    return 'purchasedOn' in row;
  }

  purchaseEditable(purchase: CardPurchase): boolean {
    return purchase.status === 'ATIVA' && purchase.installments.length > 0
      && purchase.installments.every(installment => installment.status === 'ATIVA'
        && (installment.statementStatus === 'ABERTA' || installment.statementStatus === 'PROJETADA'));
  }

  openPurchase(purchase: CardPurchase, trigger?: EventTarget | null): void {
    if (this.store.busy()) return;
    if (trigger instanceof HTMLElement) trigger.focus();
    this.store.error.set('');
    this.entryActionNotice = '';
    this.purchaseCategoryId = purchase.categoryId;
    this.purchaseNecessity = purchase.necessity;
    this.purchaseDescription = purchase.description;
    this.purchaseEntityId = purchase.entityId;
    this.editingPurchase.set(purchase);
  }

  closePurchase(): void {
    this.editingPurchase.set(null);
    this.store.error.set('');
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
      await this.store.loadEntries(true);
      this.entryActionNotice = 'Compra atualizada.';
    } catch (error) {
      if (saved) {
        this.entryActionNotice = 'Compra atualizada, mas não foi possível recarregar a lista. Tente novamente.';
      } else if (error instanceof HttpErrorResponse && error.status === 409) {
        this.store.error.set('Uma fatura desta compra foi encerrada. Recarregue o mês; apenas a entidade pode ser alterada.');
      } else {
        this.store.error.set('Não foi possível atualizar a compra. Confira os dados e tente novamente.');
      }
    } finally {
      this.store.busy.set(false);
    }
  }

  occurrencesLabel(): string {
    const count = this.store.selectedSeries().length;
    return count === 1 ? '1 ocorrência gerada' : `${count} ocorrências geradas`;
  }

  modalOccurrencesLabel(): string {
    const count = this.modalSeries().length;
    return count === 1 ? '1 ocorrência gerada' : `${count} ocorrências geradas`;
  }

  openCreate(): void {
    this.attempted = false;
    this.store.error.set('');
    this.store.entryWarning.set('');
    this.store.notice.set('');
    this.createOpen.set(true);
  }

  closeCreate(): void {
    this.attempted = false;
    this.store.error.set('');
    this.store.entryWarning.set('');
    this.store.notice.set('');
    this.createOpen.set(false);
  }

  async submit(): Promise<void> {
    this.attempted = true;
    const card = this.store.entryPaymentMethod === 'card';
    const created = await this.store.createEntry();
    if (!created) return;
    if (card) await this.store.loadEntries(true);
    this.attempted = false;
    this.createOpen.set(false);
    this.entryActionNotice = this.store.notice();
  }

  paymentChanged(): void {
    if (this.store.entryPaymentMethod === 'card') {
      if (!this.store.entryCategoryIsExpense()) this.store.entryCategoryId = null;
    }
    this.store.error.set('');
    this.store.entryWarning.set('');
    this.store.notice.set('');
  }

  async openEntry(entry: Entry, trigger?: EventTarget | null): Promise<void> {
    if (this.store.busy()) return;
    ++this.seriesRequest;
    this.seriesLoading.set(false);
    if (trigger instanceof HTMLElement) trigger.focus();
    this.store.error.set('');
    this.store.notice.set('');
    this.store.editWarning.set('');
    this.entryActionNotice = '';
    this.selectedEntryId.set(entry.id);
    this.editingEntry.set(entry);
    this.occurrenceSelection = entry.id;
    this.modalSeries.set([]);
    this.seriesOpen.set(false);
    this.store.startEditEntry(entry, true);
    this.editOpen.set(true);
    if (entry.seriesId !== null) {
      await this.ensureSeries(entry.seriesId);
    }
  }

  closeEdit(): void {
    ++this.seriesRequest;
    this.seriesLoading.set(false);
    this.store.cancelEntryEdit();
    this.selectedEntryId.set(null);
    this.editingEntry.set(null);
    this.modalSeries.set([]);
    this.seriesOpen.set(false);
    this.occurrenceSelection = null;
    this.store.editWarning.set('');
    this.editOpen.set(false);
  }

  editReadOnly(): boolean {
    const entry = this.editingEntry();
    return !entry || !this.store.entryCanChange(entry);
  }

  editDisabled(): boolean {
    if (this.editReadOnly()) return true;
    return this.store.editWalletId === null || this.store.editCategoryId === null
      || this.store.editAmount === null
      || !this.store.editExpectedOn
      || (this.store.editCategoryIsExpense() && !this.store.editingEntryUnclassified
        && this.store.editNecessity === null);
  }

  readonly entryDetailsDirty = (): boolean => {
    const entry = this.editingEntry();
    if (!entry || this.editReadOnly()) return false;
    return this.store.editWalletId !== entry.walletId
      || this.store.editCategoryId !== entry.categoryId
      || this.store.editNecessity !== entry.necessity
      || this.store.editEntityId !== entry.entityId
      || this.store.editDescription !== entry.description
      || this.store.editAmount !== entry.amount
      || this.store.editExpectedOn !== (entry.occurredOn ?? entry.expectedOn);
  };

  async toggleSeries(): Promise<void> {
    this.seriesOpen.update(open => !open);
    if (this.seriesOpen() && this.modalSeries().length === 0) {
      const seriesId = this.editingEntry()?.seriesId;
      if (seriesId !== null && seriesId !== undefined) await this.ensureSeries(seriesId);
    }
  }

  async changeOccurrence(value: number, select: HTMLSelectElement): Promise<void> {
    const occurrence = this.modalSeries().find(item => item.id === Number(value));
    if (!occurrence || occurrence.id === this.selectedEntryId() || this.store.busy()) return;
    const previousId = this.selectedEntryId();
    if (this.entryDetailsDirty() && !await this.confirmation.ask('Descartar alterações',
      'Descartar as alterações não salvas?', 'Descartar')) {
      this.occurrenceSelection = previousId;
      select.value = String(previousId);
      return;
    }
    if (!this.editOpen() || this.selectedEntryId() !== previousId) return;
    this.selectedEntryId.set(occurrence.id);
    this.editingEntry.set(occurrence);
    this.occurrenceSelection = occurrence.id;
    this.store.startEditEntry(occurrence, true);
  }

  async saveEdit(scope: 'single' | 'future'): Promise<void> {
    const editingId = this.store.editingEntryId();
    if (editingId === null || this.store.busy() || this.confirmingEdit() || this.editDisabled()) return;
    const entry = this.editingEntry();
    const description = entry?.description || 'Sem descrição';
    const message = scope === 'future'
      ? `Salvar as alterações em “${description}” e nas ocorrências futuras ainda previstas da série?`
      : `Salvar as alterações em “${description}” somente nesta ocorrência?`;
    this.confirmingEdit.set(true);
    let confirmed: boolean;
    try {
      confirmed = await this.confirmation.ask(
        scope === 'future' ? 'Confirmar edição da série' : 'Confirmar edição do lançamento',
        message, 'Salvar alterações', false);
    } finally {
      this.confirmingEdit.set(false);
    }
    if (!confirmed || this.store.editingEntryId() !== editingId) return;
    await this.store.saveEntryEdit(scope);
    if (this.store.editingEntryId() === null) {
      this.entryActionNotice = this.store.notice();
      this.closeEdit();
    }
  }

  async cancelSelectedEntry(): Promise<void> {
    const entry = this.editingEntry();
    if (!entry) return;
    await this.store.cancelEntry(entry);
    if (this.store.notice() === 'Lançamento cancelado.') {
      this.entryActionNotice = 'Lançamento cancelado.';
      this.closeEdit();
    }
  }

  private async ensureSeries(seriesId: number): Promise<void> {
    const cached = this.store.selectedSeriesId() === seriesId ? this.store.selectedSeries() : [];
    if (cached.length > 0) {
      this.modalSeries.set(cached);
      return;
    }
    if (this.seriesLoading()) return;
    const request = ++this.seriesRequest;
    this.seriesLoading.set(true);
    try {
      const occurrences = await this.store.fetchSeries(seriesId);
      if (request === this.seriesRequest && occurrences && this.editOpen()
        && this.editingEntry()?.seriesId === seriesId) {
        this.modalSeries.set(occurrences);
      }
    } finally {
      if (request === this.seriesRequest) this.seriesLoading.set(false);
    }
  }
}
