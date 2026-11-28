import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, Observable } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { Api, Necessity, Payable, PayablePayment } from '../api';
import { FinanceStore } from '../finance-store';
import { money, monthLabel, shortDate } from '../format';
import { DateField } from '../date-field';
import { MoneyField } from '../money-field';
import { ActionConfirmation } from '../action-confirmation';
import { MonthNavigation } from '../month-navigation';
import { MaintenanceDialog } from '../maintenance-dialog';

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
  readonly monthLabel = monthLabel;
  readonly shortDate = shortDate;
  readonly payables = signal<Payable[]>([]);
  readonly selected = signal<Payable | null>(null);
  readonly paymentOpen = signal(false);
  readonly payments = signal<PayablePayment[]>([]);
  readonly paymentsLoading = signal(false);
  readonly paymentsLoadFailed = signal(false);
  readonly loading = signal(false);
  readonly loadFailed = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  private loadRequest = 0;
  private selectionRequest = 0;
  month = this.store.selectedMonth;
  categoryId: number | null = null;
  entityId: number | null = null;
  necessity: Necessity | null = null;
  description = '';
  amount: number | null = null;
  dueOn = '';
  editingId: number | null = null;
  editingSeriesFrom: { seriesId: number; number: number } | null = null;
  inSeries = false;
  totalOccurrences = 2;
  walletId: number | null = null;
  paymentAmount: number | null = null;
  paidOn = new Date().toISOString().slice(0, 10);
  reversalReason = '';

  ngOnInit(): void {
    void this.load();
  }

  changeMonth(month: string): void {
    this.month = month;
    this.paymentOpen.set(false);
    ++this.selectionRequest;
    this.selected.set(null);
    this.payments.set([]);
    void this.load();
  }

  async load(): Promise<void> {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.loadFailed.set(false);
    this.error.set('');
    try {
      const items = await firstValueFrom(this.api.payables(this.month));
      if (request !== this.loadRequest) return;
      this.payables.set(items);
      if (this.selected()) {
        const selectedId = this.selected()!.id;
        const selectionRequest = this.selectionRequest;
        this.paymentsLoading.set(true);
        const [detail, history] = await Promise.all([
          firstValueFrom(this.api.payable(selectedId)),
          firstValueFrom(this.api.payablePayments(selectedId))
        ]);
        if (request !== this.loadRequest) return;
        if (selectionRequest === this.selectionRequest && this.selected()?.id === selectedId) {
          this.selected.set(detail);
          this.payments.set(history);
          this.paymentsLoadFailed.set(false);
        }
      }
    } catch (error) {
      if (request !== this.loadRequest) return;
      this.loadFailed.set(true);
      if (this.paymentsLoading()) this.paymentsLoadFailed.set(true);
      this.error.set(this.message(error, 'Não foi possível carregar as contas a pagar.'));
    } finally {
      if (request === this.loadRequest) {
        this.loading.set(false);
        this.paymentsLoading.set(false);
      }
    }
  }

  async select(payable: Payable): Promise<void> {
    const request = ++this.selectionRequest;
    this.paymentAmount = payable.amount;
    this.error.set('');
    this.notice.set('');
    this.selected.set(payable);
    this.payments.set([]);
    this.paymentsLoading.set(true);
    this.paymentsLoadFailed.set(false);
    try {
      const history = await firstValueFrom(this.api.payablePayments(payable.id));
      if (request === this.selectionRequest) this.payments.set(history);
    } catch (error) {
      if (request !== this.selectionRequest) return;
      this.paymentsLoadFailed.set(true);
      this.error.set(this.message(error, 'Não foi possível carregar os pagamentos.'));
    } finally {
      if (request === this.selectionRequest) this.paymentsLoading.set(false);
    }
  }

  openPayment(payable: Payable): void {
    if (this.busy()) return;
    this.walletId = null;
    this.paymentAmount = payable.amount;
    this.paidOn = new Date().toISOString().slice(0, 10);
    this.paymentOpen.set(true);
    void this.select(payable);
  }

  closePayment(): void {
    this.paymentOpen.set(false);
    this.error.set('');
  }

  startEdit(payable: Payable, future = false): void {
    this.editingId = payable.id;
    this.editingSeriesFrom = future && payable.seriesId && payable.occurrenceNumber
      ? { seriesId: payable.seriesId, number: payable.occurrenceNumber } : null;
    this.categoryId = payable.categoryId;
    this.entityId = payable.entityId;
    this.necessity = payable.necessity;
    this.description = payable.description;
    this.amount = payable.amount;
    this.dueOn = payable.dueOn;
    this.error.set('');
  }

  resetForm(): void {
    this.editingId = null;
    this.editingSeriesFrom = null;
    this.inSeries = false;
    this.totalOccurrences = 2;
    this.categoryId = null;
    this.entityId = null;
    this.necessity = null;
    this.description = '';
    this.amount = null;
    this.dueOn = '';
  }

  async save(): Promise<void> {
    if (this.busy()) return;
    if (this.categoryId === null || this.necessity === null || this.amount === null
      || this.amount <= 0 || !this.dueOn) {
      this.error.set('Informe categoria, necessidade, valor positivo e vencimento.');
      return;
    }
    if (this.editingId === null && this.inSeries &&
        (!Number.isInteger(this.totalOccurrences) || this.totalOccurrences < 1
          || this.totalOccurrences > 120)) {
      this.error.set('Informe de 1 a 120 meses para a série.');
      return;
    }
    const editing = this.editingId;
    const seriesFrom = this.editingSeriesFrom;
    const inSeries = this.inSeries;
    const data = { categoryId: this.categoryId, entityId: this.entityId,
      necessity: this.necessity, description: this.description, amount: this.amount, dueOn: this.dueOn };
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.csrf());
      const request: Observable<Payable | Payable[]> = editing === null
        ? inSeries
          ? this.api.createPayableSeries({ ...data, totalOccurrences: this.totalOccurrences })
          : this.api.createPayable(data)
        : seriesFrom
          ? this.api.updatePayableSeriesFrom(seriesFrom.seriesId, seriesFrom.number, data)
          : this.api.updatePayable(editing, data);
      const result = await firstValueFrom(request);
      const saved = Array.isArray(result) ? result[0] : result;
      this.month = saved.dueOn.slice(0, 7);
      this.resetForm();
      await this.refreshAfterMutation(editing === null
        ? inSeries ? 'Série cadastrada sem alterar o saldo.' : 'Conta cadastrada sem alterar o saldo.'
        : seriesFrom ? 'Contas pendentes da série atualizadas.' : 'Conta atualizada.');
    } catch (error) {
      this.error.set(this.message(error, editing === null
        ? 'Não foi possível cadastrar a conta.' : 'Não foi possível atualizar a conta.'));
    } finally {
      this.busy.set(false);
    }
  }

  async cancelFuture(payable: Payable): Promise<void> {
    if (this.busy() || !payable.seriesId || !payable.occurrenceNumber) return;
    if (!await this.confirmation.ask('Cancelar contas futuras',
      `Cancelar “${payable.description || payable.categoryName}” e as contas seguintes ainda não pagas?`
        + ' Contas pagas ou já canceladas serão preservadas.',
      'Cancelar futuras')) return;
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.csrf());
      await firstValueFrom(this.api.cancelPayableSeriesFrom(
        payable.seriesId, payable.occurrenceNumber));
      await this.refreshAfterMutation('Contas pendentes da série canceladas. Nenhum saldo foi alterado.');
    } catch (error) {
      this.error.set(this.message(error, 'Não foi possível cancelar as contas futuras.'));
    } finally {
      this.busy.set(false);
    }
  }

  async cancel(payable: Payable): Promise<void> {
    if (this.busy()) return;
    if (!await this.confirmation.ask('Cancelar conta',
      `Cancelar a conta “${payable.description || payable.categoryName}”?`,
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

  async pay(): Promise<void> {
    const payable = this.selected();
    if (!payable || this.busy()) return;
    if (this.walletId === null || !this.paidOn || this.paymentAmount === null
        || this.paymentAmount <= 0) {
      this.error.set('Informe valor integral positivo, conta pagadora e data efetiva do pagamento.');
      return;
    }
    const finalAmount = this.paymentAmount;
    if (!await this.confirmation.ask('Confirmar pagamento',
      `Confirmar pagamento integral de ${money(finalAmount)}? O saldo da conta será reduzido.`
        + (finalAmount !== payable.amount ? ' O valor da obrigação será atualizado.' : ''),
      'Confirmar pagamento', false)) return;
    if (this.busy() || this.selected()?.id !== payable.id) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.csrf());
      await firstValueFrom(this.api.payPayable(payable.id, this.walletId, this.paidOn,
        finalAmount === payable.amount ? undefined : finalAmount));
      this.paymentOpen.set(false);
      await this.refreshAfterMutation('Pagamento integral registrado. Saldo e pendência atualizados.');
    } catch (error) {
      this.error.set(this.message(error, 'Não foi possível registrar o pagamento.'));
    } finally {
      this.busy.set(false);
    }
  }

  async reverse(payment: PayablePayment): Promise<void> {
    const payable = this.selected();
    if (!payable || this.busy()) return;
    if (!this.reversalReason.trim()) {
      this.error.set('Informe o motivo da correção do pagamento.');
      return;
    }
    if (!await this.confirmation.ask('Estornar pagamento',
      'Estornar este registro de pagamento? A conta voltará a ficar pendente e o saldo estimado será corrigido.',
      'Estornar pagamento')) return;
    if (this.busy() || this.selected()?.id !== payable.id) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.csrf());
      await firstValueFrom(this.api.reversePayablePayment(payable.id, payment.id, this.reversalReason));
      this.reversalReason = '';
      await this.refreshAfterMutation('Pagamento estornado. O histórico foi preservado.');
    } catch (error) {
      this.error.set(this.message(error, 'Não foi possível estornar o pagamento.'));
    } finally {
      this.busy.set(false);
    }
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
    if (this.selected()) {
      const id = this.selected()!.id;
      const [detail, history] = await Promise.all([
        firstValueFrom(this.api.payable(id)), firstValueFrom(this.api.payablePayments(id))
      ]);
      this.selected.set(detail);
      this.payments.set(history);
    }
  }

  private async refreshAfterMutation(message: string): Promise<void> {
    this.notice.set(message);
    try {
      await this.refresh();
    } catch {
      this.selected.set(null);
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
}
