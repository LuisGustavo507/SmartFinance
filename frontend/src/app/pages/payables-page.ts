import { Component, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { Api, Necessity, Payable, PayablePayment } from '../api';
import { FinanceStore } from '../finance-store';
import { money, shortDate } from '../format';
import { DateField } from '../date-field';
import { MoneyField } from '../money-field';
import { ActionConfirmation } from '../action-confirmation';
import { MonthNavigation } from '../month-navigation';
import { MaintenanceDialog } from '../maintenance-dialog';

interface ContextMenuState {
  payable: Payable;
  x: number;
  y: number;
}

@Component({
  selector: 'app-payables-page',
  imports: [FormsModule, ButtonModule, CardModule, InputTextModule, DateField, MoneyField,
    MonthNavigation, MaintenanceDialog],
  templateUrl: './payables-page.html',
  styleUrl: './payables-page.css'
})
export class PayablesPage implements OnInit {
  readonly store = inject(FinanceStore);
  private readonly api = inject(Api);
  private readonly confirmation = inject(ActionConfirmation);
  readonly money = money;
  readonly shortDate = shortDate;

  readonly payables = signal<Payable[]>([]);
  readonly loading = signal(false);
  readonly loadFailed = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');

  readonly createOpen = signal(false);
  readonly createError = signal('');
  categoryId: number | null = null;
  entityId: number | null = null;
  necessity: Necessity | null = null;
  description = '';
  amount: number | null = null;
  dueOn = '';
  inSeries = false;
  totalOccurrences = 2;

  readonly editOpen = signal(false);
  readonly editing = signal<Payable | null>(null);
  readonly editError = signal('');
  editCategoryId: number | null = null;
  editEntityId: number | null = null;
  editNecessity: Necessity | null = null;
  editDescription = '';
  editAmount: number | null = null;
  editDueOn = '';

  readonly paymentOpen = signal(false);
  readonly paymentTarget = signal<Payable | null>(null);
  readonly paymentError = signal('');
  walletId: number | null = null;
  paymentAmount: number | null = null;
  paidOn = this.today();

  readonly reversalOpen = signal(false);
  readonly reversalTarget = signal<Payable | null>(null);
  readonly reversalPayment = signal<PayablePayment | null>(null);
  readonly reversalError = signal('');
  reversalReason = '';

  readonly historyOpen = signal(false);
  readonly historyLoaded = signal(false);
  readonly payments = signal<PayablePayment[]>([]);
  readonly paymentsLoading = signal(false);
  readonly paymentsLoadFailed = signal(false);

  readonly contextMenu = signal<ContextMenuState | null>(null);

  month = this.store.selectedMonth;
  private loadRequest = 0;
  private historyRequest = 0;
  private contextTrigger: HTMLElement | null = null;

  ngOnInit(): void {
    void this.load();
  }

  changeMonth(month: string): void {
    this.closeCreate();
    this.closeEdit();
    this.resetPayment();
    this.resetReversal();
    this.closeContextMenu(false);
    this.notice.set('');
    this.error.set('');
    this.month = month;
    void this.load();
  }

  async load(): Promise<void> {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.loadFailed.set(false);
    this.error.set('');
    try {
      const items = await firstValueFrom(this.api.payables(this.month));
      if (request === this.loadRequest) this.payables.set(items);
    } catch (error) {
      if (request !== this.loadRequest) return;
      this.loadFailed.set(true);
      this.error.set(this.message(error, 'Não foi possível carregar as contas a pagar.'));
    } finally {
      if (request === this.loadRequest) this.loading.set(false);
    }
  }

  payableLabel(payable: Payable): string {
    return payable.description || payable.categoryName;
  }

  statusLabel(payable: Payable): string {
    if (payable.status === 'ATRASADA') return 'Pendente (atrasada)';
    if (payable.status === 'QUITADA') return 'Quitada';
    if (payable.status === 'CANCELADA') return 'Cancelada';
    return 'Pendente';
  }

  isEditable(payable: Payable): boolean {
    return payable.status === 'PENDENTE' || payable.status === 'ATRASADA';
  }

  canCancelFuture(payable: Payable): boolean {
    return this.isEditable(payable) && !!payable.seriesId && payable.hasFutureEditable === true;
  }

  rowAriaLabel(payable: Payable): string {
    const action = this.isEditable(payable) ? 'Editar conta' : 'Ver detalhes da conta';
    const series = payable.seriesId
      ? `, série ${payable.occurrenceNumber}/${payable.totalOccurrences}`
      : '';
    return `${action}: ${this.payableLabel(payable)}, vencimento ${shortDate(payable.dueOn)}, `
      + `${this.statusLabel(payable)}${series}, ${money(payable.amount)}`;
  }

  openCreate(): void {
    if (this.busy()) return;
    this.resetCreate();
    this.notice.set('');
    this.error.set('');
    this.createOpen.set(true);
  }

  closeCreate(): void {
    this.createError.set('');
    this.createOpen.set(false);
    this.resetCreateFields();
  }

  readonly createDirty = (): boolean =>
    this.categoryId !== null || this.entityId !== null || this.necessity !== null
    || this.description.trim() !== '' || this.amount !== null || this.dueOn !== ''
    || this.inSeries;

  createDisabled(): boolean {
    return this.busy() || this.categoryId === null || this.necessity === null
      || this.amount === null || this.amount <= 0 || !this.dueOn
      || (this.inSeries && (!Number.isInteger(this.totalOccurrences)
        || this.totalOccurrences < 1 || this.totalOccurrences > 120));
  }

  async saveCreate(): Promise<void> {
    if (this.busy()) return;
    if (this.categoryId === null || this.necessity === null || this.amount === null
      || this.amount <= 0 || !this.dueOn) {
      this.createError.set('Informe categoria, necessidade, valor positivo e vencimento.');
      return;
    }
    if (this.inSeries && (!Number.isInteger(this.totalOccurrences)
      || this.totalOccurrences < 1 || this.totalOccurrences > 120)) {
      this.createError.set('Informe de 1 a 120 meses para a série.');
      return;
    }
    const data = { categoryId: this.categoryId, entityId: this.entityId,
      necessity: this.necessity, description: this.description, amount: this.amount,
      dueOn: this.dueOn };
    const inSeries = this.inSeries;
    this.busy.set(true);
    this.createError.set('');
    try {
      await firstValueFrom(this.api.csrf());
      const saved = inSeries
        ? (await firstValueFrom(this.api.createPayableSeries({
            ...data, totalOccurrences: this.totalOccurrences })))[0]
        : await firstValueFrom(this.api.createPayable(data));
      if (saved) this.month = saved.dueOn.slice(0, 7);
      this.closeCreate();
      await this.refreshAfterMutation(inSeries
        ? 'Série cadastrada sem alterar o saldo.'
        : 'Conta cadastrada sem alterar o saldo.');
    } catch (error) {
      this.createError.set(this.message(error, 'Não foi possível cadastrar a conta.'));
    } finally {
      this.busy.set(false);
    }
  }

  async openEdit(payable: Payable, trigger?: EventTarget | null): Promise<void> {
    if (this.busy()) return;
    this.closeContextMenu();
    if (trigger instanceof HTMLElement) trigger.focus();
    this.error.set('');
    this.notice.set('');
    this.editError.set('');
    this.editing.set(payable);
    this.editCategoryId = payable.categoryId;
    this.editEntityId = payable.entityId;
    this.editNecessity = payable.necessity;
    this.editDescription = payable.description;
    this.editAmount = payable.amount;
    this.editDueOn = payable.dueOn;
    this.resetHistory();
    this.editOpen.set(true);
    if (this.editReadOnly()) {
      this.historyOpen.set(true);
      await this.loadHistory(payable.id);
    }
  }

  closeEdit(): void {
    ++this.historyRequest;
    this.paymentsLoading.set(false);
    this.editError.set('');
    this.editOpen.set(false);
    this.editing.set(null);
    this.resetHistory();
  }

  editReadOnly(): boolean {
    const payable = this.editing();
    return !payable || !this.isEditable(payable);
  }

  canSaveFuture(): boolean {
    const payable = this.editing();
    return !!payable && this.isEditable(payable) && payable.seriesId != null
      && payable.occurrenceNumber != null && payable.hasFutureEditable === true;
  }

  editDisabled(): boolean {
    if (this.editReadOnly()) return true;
    return this.busy() || this.editCategoryId === null || this.editNecessity === null
      || this.editAmount === null || this.editAmount <= 0 || !this.editDueOn;
  }

  readonly editDirty = (): boolean => {
    const payable = this.editing();
    if (!payable || this.editReadOnly()) return false;
    return this.editCategoryId !== payable.categoryId
      || this.editEntityId !== payable.entityId
      || this.editNecessity !== payable.necessity
      || this.editDescription !== payable.description
      || this.editAmount !== payable.amount
      || this.editDueOn !== payable.dueOn;
  };

  async saveEdit(scope: 'single' | 'future'): Promise<void> {
    const payable = this.editing();
    if (!payable || this.busy() || this.editReadOnly()) return;
    if (scope === 'future' && !this.canSaveFuture()) return;
    if (this.editCategoryId === null || this.editNecessity === null || this.editAmount === null
      || this.editAmount <= 0 || !this.editDueOn) {
      this.editError.set('Informe categoria, necessidade, valor positivo e vencimento.');
      return;
    }
    const data = { categoryId: this.editCategoryId, entityId: this.editEntityId,
      necessity: this.editNecessity, description: this.editDescription,
      amount: this.editAmount, dueOn: this.editDueOn };
    const seriesId = payable.seriesId;
    const occurrenceNumber = payable.occurrenceNumber;
    this.busy.set(true);
    this.editError.set('');
    try {
      await firstValueFrom(this.api.csrf());
      const saved = scope === 'future'
        ? (await firstValueFrom(this.api.updatePayableSeriesFrom(
            seriesId!, occurrenceNumber!, data)))[0]
        : await firstValueFrom(this.api.updatePayable(payable.id, data));
      if (saved) this.month = saved.dueOn.slice(0, 7);
      this.closeEdit();
      await this.refreshAfterMutation(scope === 'future'
        ? 'Contas pendentes da série atualizadas.'
        : 'Conta atualizada.');
    } catch (error) {
      this.editError.set(this.message(error, 'Não foi possível atualizar a conta.'));
    } finally {
      this.busy.set(false);
    }
  }

  toggleHistory(): void {
    const opening = !this.historyOpen();
    this.historyOpen.set(opening);
    if (opening && !this.historyLoaded() && !this.paymentsLoading()) {
      const id = this.editing()?.id;
      if (id != null) void this.loadHistory(id);
    }
  }

  retryHistory(): void {
    const id = this.editing()?.id;
    if (id != null) void this.loadHistory(id);
  }

  openPayment(payable: Payable): void {
    this.closeContextMenu();
    if (this.busy()) return;
    this.paymentError.set('');
    this.error.set('');
    this.notice.set('');
    this.paymentTarget.set(payable);
    this.walletId = null;
    this.paymentAmount = payable.amount;
    this.paidOn = this.today();
    this.paymentOpen.set(true);
  }

  closePayment(): void {
    this.paymentError.set('');
    this.paymentOpen.set(false);
  }

  paymentDisabled(): boolean {
    return this.busy() || this.walletId === null || !this.paidOn
      || this.paymentAmount === null || this.paymentAmount <= 0;
  }

  async pay(): Promise<void> {
    const payable = this.paymentTarget();
    if (!payable || this.busy()) return;
    if (this.walletId === null || !this.paidOn || this.paymentAmount === null
      || this.paymentAmount <= 0) {
      this.paymentError.set('Informe valor integral positivo, conta pagadora e data efetiva do pagamento.');
      return;
    }
    const finalAmount = this.paymentAmount;
    if (!await this.confirmation.ask('Confirmar pagamento',
      `Confirmar pagamento integral de ${money(finalAmount)}? O saldo da conta será reduzido.`
        + (finalAmount !== payable.amount ? ' O valor da obrigação será atualizado.' : ''),
      'Confirmar pagamento', false)) return;
    if (this.busy() || this.paymentTarget()?.id !== payable.id) return;
    this.busy.set(true);
    this.paymentError.set('');
    try {
      await firstValueFrom(this.api.csrf());
      await firstValueFrom(this.api.payPayable(payable.id, this.walletId, this.paidOn,
        finalAmount === payable.amount ? undefined : finalAmount));
      this.closePayment();
      await this.refreshAfterMutation('Pagamento integral registrado. Saldo e pendência atualizados.');
    } catch (error) {
      this.paymentError.set(this.message(error, 'Não foi possível registrar o pagamento.'));
    } finally {
      this.busy.set(false);
    }
  }

  async cancel(payable: Payable): Promise<void> {
    this.closeContextMenu();
    if (this.busy()) return;
    if (!await this.confirmation.ask('Cancelar conta',
      `Cancelar a conta “${this.payableLabel(payable)}”?`,
      'Cancelar conta')) return;
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.csrf());
      await firstValueFrom(this.api.cancelPayable(payable.id));
      await this.refreshAfterMutation('Conta cancelada. Nenhum saldo foi alterado.');
    } catch (error) {
      this.error.set(this.message(error, 'Não foi possível cancelar a conta.'));
    } finally {
      this.busy.set(false);
    }
  }

  async cancelFuture(payable: Payable): Promise<void> {
    this.closeContextMenu();
    if (this.busy() || !this.canCancelFuture(payable)) return;
    if (!await this.confirmation.ask('Cancelar contas futuras',
      `Cancelar “${this.payableLabel(payable)}” e as contas seguintes ainda não pagas?`
        + ' Contas pagas ou já canceladas serão preservadas.',
      'Cancelar futuras')) return;
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.csrf());
      await firstValueFrom(this.api.cancelPayableSeriesFrom(
        payable.seriesId!, payable.occurrenceNumber!));
      await this.refreshAfterMutation('Contas pendentes da série canceladas. Nenhum saldo foi alterado.');
    } catch (error) {
      this.error.set(this.message(error, 'Não foi possível cancelar as contas futuras.'));
    } finally {
      this.busy.set(false);
    }
  }

  async startReversal(payable: Payable): Promise<void> {
    this.closeContextMenu();
    if (this.busy() || payable.status !== 'QUITADA') return;
    this.busy.set(true);
    this.error.set('');
    try {
      const history = await firstValueFrom(this.api.payablePayments(payable.id));
      const payment = [...history].reverse().find(item => !item.reversedAt);
      if (!payment) {
        this.error.set('Não há pagamento válido para estornar nesta conta.');
        return;
      }
      this.reversalTarget.set(payable);
      this.reversalPayment.set(payment);
      this.reversalReason = '';
      this.reversalError.set('');
      this.reversalOpen.set(true);
    } catch (error) {
      this.error.set(this.message(error, 'Não foi possível consultar o pagamento para estorno.'));
    } finally {
      this.busy.set(false);
    }
  }

  closeReversal(): void {
    this.reversalError.set('');
    this.reversalOpen.set(false);
    this.reversalReason = '';
    this.reversalTarget.set(null);
    this.reversalPayment.set(null);
  }

  async reverse(): Promise<void> {
    const payable = this.reversalTarget();
    const payment = this.reversalPayment();
    if (!payable || !payment || this.busy()) return;
    if (!this.reversalReason.trim()) {
      this.reversalError.set('Informe o motivo da correção do pagamento.');
      return;
    }
    this.busy.set(true);
    this.reversalError.set('');
    try {
      await firstValueFrom(this.api.csrf());
      await firstValueFrom(this.api.reversePayablePayment(
        payable.id, payment.id, this.reversalReason.trim()));
      this.closeReversal();
      await this.refreshAfterMutation('Pagamento estornado. O histórico foi preservado.');
    } catch (error) {
      this.reversalError.set(this.message(error, 'Não foi possível estornar o pagamento.'));
    } finally {
      this.busy.set(false);
    }
  }

  openContextMenu(event: MouseEvent, payable: Payable, trigger: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.busy() || !this.hasActions(payable)) {
      this.closeContextMenu(false);
      return;
    }
    this.showContextMenu(payable, event.clientX, event.clientY, this.actionCount(payable), trigger);
  }

  openActions(event: Event, payable: Payable, trigger: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.busy() || !this.hasActions(payable)) return;
    const rect = trigger.getBoundingClientRect();
    this.showContextMenu(payable, rect.left, rect.bottom + 4,
      this.actionCount(payable), trigger);
  }

  rowKeydown(event: KeyboardEvent, payable: Payable, trigger: HTMLElement): void {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    if (this.busy() || !this.hasActions(payable)) return;
    const rect = trigger.getBoundingClientRect();
    this.showContextMenu(payable, rect.left, rect.bottom + 4,
      this.actionCount(payable), trigger);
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
    if (event.target instanceof Element && event.target.closest('.payable-context-menu')) return;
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

  private hasActions(payable: Payable): boolean {
    return this.actionCount(payable) > 0;
  }

  private actionCount(payable: Payable): number {
    if (payable.status === 'QUITADA') return 1;
    if (!this.isEditable(payable)) return 0;
    return this.canCancelFuture(payable) ? 3 : 2;
  }

  private showContextMenu(payable: Payable, x: number, y: number,
                          count: number, trigger: HTMLElement): void {
    const margin = 8;
    const width = 240;
    const height = count * 44 + 8;
    const left = Math.max(margin, Math.min(x, window.innerWidth - width - margin));
    const top = Math.max(margin, Math.min(y, window.innerHeight - height - margin));
    this.contextTrigger = trigger;
    this.contextMenu.set({ payable, x: left, y: top });
    queueMicrotask(() => {
      document.querySelector<HTMLElement>('.payable-context-menu [role="menuitem"]')?.focus();
    });
  }

  private async loadHistory(payableId: number): Promise<void> {
    const request = ++this.historyRequest;
    this.paymentsLoading.set(true);
    this.paymentsLoadFailed.set(false);
    try {
      const history = await firstValueFrom(this.api.payablePayments(payableId));
      if (request !== this.historyRequest || this.editing()?.id !== payableId) return;
      this.payments.set(history);
      this.historyLoaded.set(true);
    } catch {
      if (request === this.historyRequest) this.paymentsLoadFailed.set(true);
    } finally {
      if (request === this.historyRequest) this.paymentsLoading.set(false);
    }
  }

  private resetHistory(): void {
    ++this.historyRequest;
    this.paymentsLoading.set(false);
    this.historyOpen.set(false);
    this.historyLoaded.set(false);
    this.payments.set([]);
    this.paymentsLoadFailed.set(false);
  }

  private resetCreate(): void {
    this.createError.set('');
    this.resetCreateFields();
  }

  private resetCreateFields(): void {
    this.categoryId = null;
    this.entityId = null;
    this.necessity = null;
    this.description = '';
    this.amount = null;
    this.dueOn = '';
    this.inSeries = false;
    this.totalOccurrences = 2;
  }

  private resetPayment(): void {
    this.paymentError.set('');
    this.paymentOpen.set(false);
    this.paymentTarget.set(null);
    this.walletId = null;
    this.paymentAmount = null;
  }

  private resetReversal(): void {
    this.reversalError.set('');
    this.reversalOpen.set(false);
    this.reversalReason = '';
    this.reversalTarget.set(null);
    this.reversalPayment.set(null);
  }

  private async refresh(): Promise<void> {
    const [items, wallets, summary] = await Promise.all([
      firstValueFrom(this.api.payables(this.month)),
      firstValueFrom(this.api.wallets()),
      firstValueFrom(this.api.monthlySummary(this.store.selectedMonth))
    ]);
    this.payables.set(items);
    this.store.wallets.set(wallets);
    this.store.monthlySummary.set(summary);
  }

  private async refreshAfterMutation(message: string): Promise<void> {
    this.notice.set(message);
    this.error.set('');
    this.loadFailed.set(false);
    try {
      await this.refresh();
    } catch {
      this.payables.set([]);
      this.loadFailed.set(true);
      this.error.set('A operação foi concluída, mas não foi possível atualizar a tela. Use Tentar novamente para recarregar.');
    }
  }

  private message(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 404) return 'Conta, categoria ou carteira indisponível para este usuário.';
      if (error.status === 409) return 'A conta já foi quitada, cancelada ou alterada. Atualize e tente novamente.';
      if (error.status === 400) return 'Confira os dados e a data informados.';
      if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
      if (error.status === 403) return 'Verificação de segurança falhou. Recarregue a página.';
    }
    return fallback;
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }
}
