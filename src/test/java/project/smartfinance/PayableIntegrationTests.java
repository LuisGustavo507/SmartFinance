package project.smartfinance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import project.smartfinance.application.payable.Payables;

@SpringBootTest
@AutoConfigureMockMvc
@Import(PostgresTestConfiguration.class)
class PayableIntegrationTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired Payables payables;

    @Test
    void obligationDoesNotMoveBalanceAndPaymentReversalAreCountedOnce() throws Exception {
        Cookie csrf = csrf();
        register(csrf, "payable-flow@example.test");
        Cookie owner = login(csrf, "payable-flow@example.test");
        int walletA = wallet(csrf, owner, "Conta A");
        int walletB = wallet(csrf, owner, "Conta B");
        int category = category(csrf, owner, "Energia", "DESPESA");
        int entity = entity(csrf, owner, "Distribuidora");
        LocalDate due = LocalDate.now(ZoneId.of("America/Sao_Paulo")).minusDays(4);
        String month = due.toString().substring(0, 7);
        int id = id(mvc.perform(mutate(post("/api/payables"), csrf, owner)
                        .content(payable(category, entity, due, "100.00")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ATRASADA"))
                .andReturn());
        mvc.perform(get("/api/wallets/{id}", walletA).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(100));
        mvc.perform(get("/api/monthly-summary").param("month", month)
                        .param("entityId", String.valueOf(entity)).cookie(owner))
                .andExpect(jsonPath("$.pendingExpenses").value(100))
                .andExpect(jsonPath("$.realizedExpenses").value(0))
                .andExpect(jsonPath("$.plannedExpenses").value(0))
                .andExpect(jsonPath("$.projectedResult").value(-100))
                .andExpect(jsonPath("$.categoryTotals[0].pendingExpenses").value(100))
                .andExpect(jsonPath("$.necessityTotals[0].pendingExpenses").value(100));
        mvc.perform(get("/api/annual-overview").param("year", month.substring(0, 4)).cookie(owner))
                .andExpect(jsonPath("$.expenseTotals[%d]".formatted(due.getMonthValue() - 1))
                        .value(100));
        mvc.perform(get("/api/annual-overview/categories/{categoryId}/items", category)
                        .param("year", month.substring(0, 4)).cookie(owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].source").value("CONTA_PAGAR"))
                .andExpect(jsonPath("$[0].month").value(due.getMonthValue()))
                .andExpect(jsonPath("$[0].amount").value(100));
        mvc.perform(get("/api/payables").param("month", due.plusMonths(2).toString().substring(0, 7))
                        .cookie(owner))
                .andExpect(jsonPath("$[0].id").value(id))
                .andExpect(jsonPath("$[0].status").value("ATRASADA"))
                .andExpect(jsonPath("$[0].hasFutureEditable").value(false));
        mvc.perform(mutate(post("/api/payables/{id}/payments", id), csrf, owner)
                        .content("{\"walletId\":%d,\"paidOn\":\"%s\"}".formatted(
                                walletA, LocalDate.now(ZoneId.of("America/Sao_Paulo")))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").value(100));
        int paymentId = jdbc.queryForObject("""
                SELECT id FROM pagamento_conta_pagar WHERE conta_pagar_id = ?
                """, Integer.class, id);
        mvc.perform(get("/api/wallets/{id}", walletA).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(0));
        mvc.perform(get("/api/monthly-summary").param("month", month).cookie(owner))
                .andExpect(jsonPath("$.realizedExpenses").value(100))
                .andExpect(jsonPath("$.pendingExpenses").value(0))
                .andExpect(jsonPath("$.projectedResult").value(-100));
        mvc.perform(get("/api/annual-overview").param("year", month.substring(0, 4)).cookie(owner))
                .andExpect(jsonPath("$.categories[0].categoryName").value("Energia"))
                .andExpect(jsonPath("$.expenseTotals[%d]".formatted(due.getMonthValue() - 1))
                        .value(100))
                .andExpect(jsonPath("$.results[%d]".formatted(due.getMonthValue() - 1))
                        .value(-100));
        mvc.perform(mutate(post("/api/payables/{id}/payments", id), csrf, owner)
                        .content("{\"walletId\":%d,\"paidOn\":\"%s\"}".formatted(walletB, due)))
                .andExpect(status().isConflict());
        mvc.perform(mutate(post("/api/payables/{id}/payments/{paymentId}/reverse", id, paymentId),
                        csrf, owner).content("{\"reason\":\"Conta informada por engano\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reversalReason").value("Conta informada por engano"));
        mvc.perform(mutate(post("/api/payables/{id}/payments/{paymentId}/reverse", id, paymentId),
                        csrf, owner).content("{\"reason\":\"Tentar novamente\"}"))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/wallets/{id}", walletA).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(100));
        mvc.perform(get("/api/monthly-summary").param("month", month).cookie(owner))
                .andExpect(jsonPath("$.pendingExpenses").value(100))
                .andExpect(jsonPath("$.realizedExpenses").value(0));
        mvc.perform(get("/api/annual-overview").param("year", month.substring(0, 4)).cookie(owner))
                .andExpect(jsonPath("$.expenseTotals[%d]".formatted(due.getMonthValue() - 1))
                        .value(100));
        mvc.perform(mutate(put("/api/payables/{id}", id), csrf, owner)
                        .content(payable(category, entity, due, "90.00")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amount").value(90));
        mvc.perform(mutate(post("/api/payables/{id}/payments", id), csrf, owner)
                        .content("{\"walletId\":%d,\"paidOn\":\"%s\"}".formatted(
                                walletB, LocalDate.now(ZoneId.of("America/Sao_Paulo")))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").value(90));
        mvc.perform(get("/api/wallets/{id}", walletB).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(10));
        mvc.perform(get("/api/payables/{id}/payments", id).cookie(owner))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].reversedAt").isNotEmpty())
                .andExpect(jsonPath("$[1].reversedAt").isEmpty());
        mvc.perform(mutate(post("/api/payables/{id}/cancel", id), csrf, owner))
                .andExpect(status().isConflict());
        int corrected = jdbc.queryForObject("""
                SELECT id FROM pagamento_conta_pagar
                WHERE conta_pagar_id = ? AND estornado_em IS NULL
                """, Integer.class, id);
        mvc.perform(mutate(post("/api/payables/{id}/payments/{paymentId}/reverse", id, corrected),
                        csrf, owner).content("{\"reason\":\"Pagamento também incorreto\"}"))
                .andExpect(status().isOk());
        mvc.perform(mutate(post("/api/payables/{id}/cancel", id), csrf, owner))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/payables/{id}/payments", id).cookie(owner))
                .andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/wallets/{id}", walletB).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(100));
    }

    @Test
    void cancellationValidationIsolationAndExistingEntriesStayUnchanged() throws Exception {
        Cookie csrf = csrf();
        register(csrf, "payable-own@example.test");
        register(csrf, "payable-other@example.test");
        Cookie owner = login(csrf, "payable-own@example.test");
        Cookie other = login(csrf, "payable-other@example.test");
        int walletId = wallet(csrf, owner, "Conta própria");
        int category = category(csrf, owner, "Internet", "DESPESA");
        int income = category(csrf, owner, "Salário", "RECEITA");
        LocalDate due = LocalDate.now(ZoneId.of("America/Sao_Paulo")).plusDays(5);
        String body = payable(category, null, due, "45.00");
        mvc.perform(mutate(post("/api/payables"), csrf, owner)
                        .content(payable(income, null, due, "45.00")))
                .andExpect(status().isNotFound());
        mvc.perform(mutate(post("/api/payables"), csrf, owner)
                        .content(payable(category, null, due, "0.00")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/payables").cookie(owner).contentType("application/json")
                        .content(body))
                .andExpect(status().isForbidden());
        int id = id(mvc.perform(mutate(post("/api/payables"), csrf, owner).content(body))
                .andExpect(status().isCreated()).andReturn());
        mvc.perform(get("/api/payables/{id}", id).cookie(other))
                .andExpect(status().isNotFound());
        mvc.perform(mutate(put("/api/payables/{id}", id), csrf, other).content(body))
                .andExpect(status().isNotFound());
        mvc.perform(mutate(post("/api/payables/{id}/payments", id), csrf, other)
                        .content("{\"walletId\":%d,\"paidOn\":\"%s\"}".formatted(walletId, due)))
                .andExpect(status().isNotFound());
        mvc.perform(mutate(post("/api/payables/{id}/payments", id), csrf, owner)
                        .content("{\"walletId\":%d,\"paidOn\":\"%s\"}".formatted(
                                walletId, due.plusDays(1))))
                .andExpect(status().isBadRequest());
        mvc.perform(mutate(post("/api/payables/{id}/payments", id), csrf, owner)
                        .content("{\"walletId\":%d,\"amount\":0,\"paidOn\":\"%s\"}"
                                .formatted(walletId, LocalDate.now(ZoneId.of("America/Sao_Paulo")))))
                .andExpect(status().isBadRequest());
        mvc.perform(mutate(post("/api/payables/{id}/cancel", id), csrf, owner))
                .andExpect(status().isNoContent());
        mvc.perform(mutate(post("/api/payables/{id}/cancel", id), csrf, owner))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/monthly-summary").param("month", due.toString().substring(0, 7))
                        .cookie(owner))
                .andExpect(jsonPath("$.pendingExpenses").value(0));
        mvc.perform(get("/api/wallets/{id}", walletId).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(100));
    }

    @Test
    void correctsWholeObligationWhenPayingAndKeepsCorrectionAfterReversal() throws Exception {
        Cookie csrf = csrf();
        register(csrf, "payable-correct-value@example.test");
        Cookie owner = login(csrf, "payable-correct-value@example.test");
        int wallet = wallet(csrf, owner, "Conta para valor corrigido");
        int category = category(csrf, owner, "Serviços", "DESPESA");
        LocalDate today = LocalDate.now(ZoneId.of("America/Sao_Paulo"));
        int id = id(mvc.perform(mutate(post("/api/payables"), csrf, owner)
                .content(payable(category, null, today, "80.00")))
                .andExpect(status().isCreated()).andReturn());
        int paymentId = id(mvc.perform(mutate(post("/api/payables/{id}/payments", id), csrf, owner)
                .content("{\"walletId\":%d,\"amount\":60.00,\"paidOn\":\"%s\"}"
                        .formatted(wallet, today)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").value(60)).andReturn());
        mvc.perform(get("/api/payables/{id}", id).cookie(owner))
                .andExpect(jsonPath("$.amount").value(60))
                .andExpect(jsonPath("$.status").value("QUITADA"));
        mvc.perform(get("/api/wallets/{id}", wallet).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(40));
        mvc.perform(get("/api/monthly-summary").param("month", today.toString().substring(0, 7))
                .cookie(owner))
                .andExpect(jsonPath("$.realizedExpenses").value(60))
                .andExpect(jsonPath("$.pendingExpenses").value(0));
        mvc.perform(mutate(post("/api/payables/{id}/payments/{paymentId}/reverse", id, paymentId),
                csrf, owner).content("{\"reason\":\"Registro duplicado\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/payables/{id}", id).cookie(owner))
                .andExpect(jsonPath("$.amount").value(60))
                .andExpect(jsonPath("$.status").value("PENDENTE"));
        mvc.perform(get("/api/monthly-summary").param("month", today.toString().substring(0, 7))
                .cookie(owner))
                .andExpect(jsonPath("$.pendingExpenses").value(60))
                .andExpect(jsonPath("$.realizedExpenses").value(0));
        mvc.perform(get("/api/wallets/{id}", wallet).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(100));
    }

    @Test
    void monthlySeriesPreservesPaidAndCancelledOccurrencesDuringFutureChanges() throws Exception {
        Cookie csrf = csrf();
        register(csrf, "payable-series@example.test");
        register(csrf, "payable-series-other@example.test");
        Cookie owner = login(csrf, "payable-series@example.test");
        Cookie other = login(csrf, "payable-series-other@example.test");
        int wallet = wallet(csrf, owner, "Conta série");
        int category = category(csrf, owner, "Moradia", "DESPESA");
        String body = payable(category, null, LocalDate.of(2026, 1, 31), "20.00")
                .replace("}", ",\"totalOccurrences\":4}");
        MvcResult created = mvc.perform(mutate(post("/api/payables/series"), csrf, owner)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[0].dueOn").value("2026-01-31"))
                .andExpect(jsonPath("$[1].dueOn").value("2026-02-28"))
                .andExpect(jsonPath("$[2].dueOn").value("2026-03-31"))
                .andExpect(jsonPath("$[2].occurrenceNumber").value(3))
                .andExpect(jsonPath("$[3].dueOn").value("2026-04-30"))
                .andExpect(jsonPath("$[0].hasFutureEditable").value(true))
                .andExpect(jsonPath("$[3].hasFutureEditable").value(false))
                .andReturn();
        String json = created.getResponse().getContentAsString();
        int seriesId = com.jayway.jsonpath.JsonPath.read(json, "$[0].seriesId");
        int firstId = com.jayway.jsonpath.JsonPath.read(json, "$[0].id");
        int secondId = com.jayway.jsonpath.JsonPath.read(json, "$[1].id");
        mvc.perform(get("/api/payables/series/{id}", seriesId).cookie(other))
                .andExpect(status().isNotFound());
        mvc.perform(mutate(put("/api/payables/series/{id}/occurrences/2", seriesId),
                        csrf, other).content(payable(category, null, LocalDate.of(2026, 2, 10), "30")))
                .andExpect(status().isNotFound());
        mvc.perform(mutate(post("/api/payables/{id}/payments", firstId), csrf, owner)
                .content("{\"walletId\":%d,\"paidOn\":\"%s\"}".formatted(wallet,
                        LocalDate.now(ZoneId.of("America/Sao_Paulo")))))
                .andExpect(status().isCreated());
        mvc.perform(mutate(put("/api/payables/series/{id}/occurrences/2", seriesId),
                        csrf, owner)
                        .content(payable(category, null, LocalDate.of(2026, 2, 10), "30.00")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].dueOn").value("2026-02-10"))
                .andExpect(jsonPath("$[1].dueOn").value("2026-03-10"))
                .andExpect(jsonPath("$[2].dueOn").value("2026-04-10"))
                .andExpect(jsonPath("$[0].hasFutureEditable").value(true))
                .andExpect(jsonPath("$[2].hasFutureEditable").value(false));
        mvc.perform(get("/api/payables/series/{id}", seriesId).cookie(owner))
                .andExpect(jsonPath("$[0].status").value("QUITADA"))
                .andExpect(jsonPath("$[0].amount").value(20))
                .andExpect(jsonPath("$[1].amount").value(30));
        mvc.perform(mutate(put("/api/payables/series/{id}/occurrences/1", seriesId),
                        csrf, owner).content(payable(category, null, LocalDate.of(2026, 2, 10), "40")))
                .andExpect(status().isConflict());
        mvc.perform(mutate(post("/api/payables/{id}/cancel", secondId), csrf, owner))
                .andExpect(status().isNoContent());
        mvc.perform(mutate(put("/api/payables/series/{id}/occurrences/3", seriesId),
                        csrf, owner)
                        .content(payable(category, null, LocalDate.of(2026, 3, 15), "35.00")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].dueOn").value("2026-03-15"))
                .andExpect(jsonPath("$[1].dueOn").value("2026-04-15"));
        mvc.perform(get("/api/payables/series/{id}", seriesId).cookie(owner))
                .andExpect(jsonPath("$[1].status").value("CANCELADA"))
                .andExpect(jsonPath("$[1].dueOn").value("2026-02-10"))
                .andExpect(jsonPath("$[2].amount").value(35));
        mvc.perform(mutate(post("/api/payables/series/{id}/occurrences/2/cancel", seriesId),
                        csrf, owner)).andExpect(status().isConflict());
        mvc.perform(mutate(post("/api/payables/series/{id}/occurrences/1/cancel", seriesId),
                        csrf, owner)).andExpect(status().isConflict());
        mvc.perform(mutate(post("/api/payables/series/{id}/occurrences/3/cancel", seriesId),
                        csrf, owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("QUITADA"))
                .andExpect(jsonPath("$[1].status").value("CANCELADA"))
                .andExpect(jsonPath("$[2].status").value("CANCELADA"))
                .andExpect(jsonPath("$[3].status").value("CANCELADA"))
                .andExpect(jsonPath("$[0].hasFutureEditable").value(false))
                .andExpect(jsonPath("$[2].hasFutureEditable").value(false))
                .andExpect(jsonPath("$[3].hasFutureEditable").value(false));
        mvc.perform(get("/api/monthly-summary").param("month", "2026-03").cookie(owner))
                .andExpect(jsonPath("$.pendingExpenses").value(0));
        mvc.perform(get("/api/wallets/{id}", wallet).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(80));
        mvc.perform(mutate(post("/api/payables/series"), csrf, owner)
                .content(body.replace("\"totalOccurrences\":4", "\"totalOccurrences\":121")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void annualOverviewMovesAdvancePaidSeriesToPaymentMonthAndRestoresReversedPayments()
            throws Exception {
        Cookie csrf = csrf();
        register(csrf, "payable-annual-payment@example.test");
        Cookie owner = login(csrf, "payable-annual-payment@example.test");
        int wallet = wallet(csrf, owner, "Conta antecipação");
        int category = category(csrf, owner, "Empréstimo", "DESPESA");
        LocalDate paidOn = LocalDate.now(ZoneId.of("America/Sao_Paulo"));
        LocalDate firstDue = LocalDate.of(paidOn.getYear() + 1, 1, 10);
        String body = payable(category, null, firstDue, "10.00")
                .replace("}", ",\"totalOccurrences\":20}");
        MvcResult created = mvc.perform(mutate(post("/api/payables/series"), csrf, owner)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.length()").value(20)).andReturn();
        String occurrences = created.getResponse().getContentAsString();
        int firstId = com.jayway.jsonpath.JsonPath.read(occurrences, "$[0].id");
        int lastId = com.jayway.jsonpath.JsonPath.read(occurrences, "$[19].id");
        int dueYear = firstDue.getYear();
        int paymentYear = paidOn.getYear();
        int paymentMonth = paidOn.getMonthValue() - 1;

        mvc.perform(get("/api/annual-overview").param("year", String.valueOf(paymentYear))
                        .cookie(owner))
                .andExpect(jsonPath("$.expenseTotals[%d]".formatted(paymentMonth)).value(0));
        mvc.perform(get("/api/annual-overview").param("year", String.valueOf(dueYear))
                        .cookie(owner))
                .andExpect(jsonPath("$.expenseTotals[0]").value(10));

        int firstPayment = 0;
        for (int number = 0; number < 20; number++) {
            int id = com.jayway.jsonpath.JsonPath.read(occurrences, "$[%d].id".formatted(number));
            MvcResult payment = mvc.perform(
                    mutate(post("/api/payables/{id}/payments", id), csrf, owner)
                            .content("{\"walletId\":%d,\"paidOn\":\"%s\"}"
                                    .formatted(wallet, paidOn)))
                    .andExpect(status().isCreated()).andReturn();
            if (number == 0) firstPayment = id(payment);
            if (number == 18) {
                mvc.perform(get("/api/annual-overview")
                                .param("year", String.valueOf(paymentYear)).cookie(owner))
                        .andExpect(jsonPath("$.expenseTotals[%d]".formatted(paymentMonth))
                                .value(190));
                mvc.perform(get("/api/annual-overview")
                                .param("year", String.valueOf(dueYear + 1)).cookie(owner))
                        .andExpect(jsonPath("$.expenseTotals[%d]"
                                .formatted(firstDue.plusMonths(19).getMonthValue() - 1))
                                .value(10));
            }
        }

        mvc.perform(get("/api/annual-overview").param("year", String.valueOf(paymentYear))
                        .cookie(owner))
                .andExpect(jsonPath("$.categories[0].categoryName").value("Empréstimo"))
                .andExpect(jsonPath("$.categories[0].months[%d]".formatted(paymentMonth))
                        .value(200))
                .andExpect(jsonPath("$.expenseTotals[%d]".formatted(paymentMonth)).value(200))
                .andExpect(jsonPath("$.results[%d]".formatted(paymentMonth)).value(-200));
        mvc.perform(get("/api/annual-overview/categories/{categoryId}/items", category)
                        .param("year", String.valueOf(paymentYear)).cookie(owner))
                .andExpect(jsonPath("$.length()").value(20))
                .andExpect(jsonPath("$[0].month").value(paidOn.getMonthValue()))
                .andExpect(jsonPath("$[0].amount").value(10));
        mvc.perform(get("/api/annual-overview").param("year", String.valueOf(dueYear))
                        .cookie(owner))
                .andExpect(jsonPath("$.categories").isEmpty())
                .andExpect(jsonPath("$.expenseTotals[0]").value(0));
        mvc.perform(get("/api/annual-overview").param("year", String.valueOf(dueYear + 1))
                        .cookie(owner))
                .andExpect(jsonPath("$.categories").isEmpty());
        mvc.perform(get("/api/monthly-summary")
                        .param("month", firstDue.toString().substring(0, 7)).cookie(owner))
                .andExpect(jsonPath("$.realizedExpenses").value(10));
        mvc.perform(get("/api/monthly-summary")
                        .param("month", paidOn.toString().substring(0, 7)).cookie(owner))
                .andExpect(jsonPath("$.realizedExpenses").value(0));
        mvc.perform(get("/api/wallets/{id}", wallet).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(-100));

        mvc.perform(mutate(post("/api/payables/{id}/payments/{paymentId}/reverse",
                        firstId, firstPayment), csrf, owner)
                        .content("{\"reason\":\"Pagamento lançado por engano\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/annual-overview").param("year", String.valueOf(paymentYear))
                        .cookie(owner))
                .andExpect(jsonPath("$.expenseTotals[%d]".formatted(paymentMonth)).value(190));
        mvc.perform(get("/api/annual-overview").param("year", String.valueOf(dueYear))
                        .cookie(owner))
                .andExpect(jsonPath("$.expenseTotals[0]").value(10));

        mvc.perform(mutate(post("/api/payables/{id}/payments", firstId), csrf, owner)
                        .content("{\"walletId\":%d,\"amount\":15.00,\"paidOn\":\"%s\"}"
                                .formatted(wallet, paidOn)))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/annual-overview").param("year", String.valueOf(paymentYear))
                        .cookie(owner))
                .andExpect(jsonPath("$.expenseTotals[%d]".formatted(paymentMonth)).value(205));
        mvc.perform(get("/api/annual-overview").param("year", String.valueOf(dueYear))
                        .cookie(owner))
                .andExpect(jsonPath("$.expenseTotals[0]").value(0));
        mvc.perform(get("/api/payables/{id}", lastId).cookie(owner))
                .andExpect(jsonPath("$.status").value("QUITADA"));
    }

    @Test
    void concurrentPaymentsOnlyCreateOneFinancialOutflow() throws Exception {
        Cookie csrf = csrf();
        int ownerId = register(csrf, "payable-concurrent@example.test");
        Cookie owner = login(csrf, "payable-concurrent@example.test");
        int wallet = wallet(csrf, owner, "Conta concorrente");
        int category = category(csrf, owner, "Aluguel", "DESPESA");
        LocalDate today = LocalDate.now(ZoneId.of("America/Sao_Paulo"));
        int id = id(mvc.perform(mutate(post("/api/payables"), csrf, owner)
                        .content(payable(category, null, today, "75.00")))
                .andExpect(status().isCreated()).andReturn());
        try (var executor = Executors.newFixedThreadPool(2)) {
            var ready = new CountDownLatch(2);
            var start = new CountDownLatch(1);
            var first = executor.submit(() -> attemptPay(ownerId, id, wallet, today, ready, start));
            var second = executor.submit(() -> attemptPay(ownerId, id, wallet, today, ready, start));
            ready.await();
            start.countDown();
            assertThat(first.get() + second.get()).isEqualTo(1);
        }
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM pagamento_conta_pagar
                WHERE conta_pagar_id = ? AND estornado_em IS NULL
                """, Integer.class, id)).isEqualTo(1);
        mvc.perform(get("/api/wallets/{id}", wallet).cookie(owner))
                .andExpect(jsonPath("$.estimatedBalance").value(25));
    }

    private int attemptPay(int ownerId, int id, int wallet, LocalDate today,
            CountDownLatch ready, CountDownLatch start) {
        ready.countDown();
        try {
            start.await();
            payables.pay(ownerId, id, wallet, null, today);
            return 1;
        } catch (Payables.Conflict expected) {
            return 0;
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new RuntimeException(exception);
        }
    }

    private String payable(int category, Integer entity, LocalDate due, String amount) {
        return """
                {"categoryId":%d,"entityId":%s,"description":"Conta de serviço",
                 "necessity":"NECESSARIA","amount":%s,"dueOn":"%s"}
                """.formatted(category, entity == null ? "null" : entity, amount, due);
    }

    private MockHttpServletRequestBuilder mutate(MockHttpServletRequestBuilder request,
            Cookie csrf, Cookie owner) {
        return request.cookie(csrf, owner).header("X-XSRF-TOKEN", csrf.getValue())
                .contentType("application/json");
    }

    private int wallet(Cookie csrf, Cookie owner, String name) throws Exception {
        return id(mvc.perform(mutate(post("/api/wallets"), csrf, owner).content("""
                {"name":"%s","initialBalance":100,"initialBalanceDate":"2026-01-01"}
                """.formatted(name))).andExpect(status().isCreated()).andReturn());
    }

    private int category(Cookie csrf, Cookie owner, String name, String kind) throws Exception {
        return id(mvc.perform(mutate(post("/api/categories"), csrf, owner).content("""
                {"name":"%s","kind":"%s"}
                """.formatted(name, kind))).andExpect(status().isCreated()).andReturn());
    }

    private int entity(Cookie csrf, Cookie owner, String name) throws Exception {
        return id(mvc.perform(mutate(post("/api/entities"), csrf, owner).content("""
                {"name":"%s"}
                """.formatted(name))).andExpect(status().isCreated()).andReturn());
    }

    private Cookie csrf() throws Exception {
        Cookie cookie = mvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isNoContent()).andReturn()
                .getResponse().getCookie("XSRF-TOKEN");
        assertThat(cookie).isNotNull();
        return cookie;
    }

    private int register(Cookie csrf, String email) throws Exception {
        return id(mvc.perform(post("/api/auth/register").cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType("application/json").content("""
                                {"name":"Teste","email":"%s","password":"senha-de-teste-segura"}
                                """.formatted(email)))
                .andExpect(status().isCreated()).andReturn());
    }

    private Cookie login(Cookie csrf, String email) throws Exception {
        MvcResult response = mvc.perform(post("/api/auth/login").cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType("application/json").content("""
                                {"email":"%s","password":"senha-de-teste-segura"}
                                """.formatted(email)))
                .andExpect(status().isNoContent()).andReturn();
        String header = response.getResponse().getHeaders(HttpHeaders.SET_COOKIE).stream()
                .filter(value -> value.startsWith("SF_ACCESS="))
                .findFirst().orElseThrow();
        return new Cookie("SF_ACCESS", header.substring("SF_ACCESS=".length(),
                header.indexOf(';')));
    }

    private int id(MvcResult response) throws Exception {
        return Integer.parseInt(com.jayway.jsonpath.JsonPath.read(
                response.getResponse().getContentAsString(), "$.id").toString());
    }
}
