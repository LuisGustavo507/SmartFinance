package project.smartfinance.application.summary;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import project.smartfinance.domain.category.Category.Kind;
import project.smartfinance.domain.summary.AnnualCategoryItem;
import project.smartfinance.domain.summary.AnnualOverview;

@Service
public class AnnualOverviews {
    private final AnnualOverviewReader reader;

    public AnnualOverviews(AnnualOverviewReader reader) {
        this.reader = reader;
    }

    @Transactional(readOnly = true)
    public AnnualOverview get(int ownerUserId, int year) {
        validateYear(year);
        LocalDate from = LocalDate.of(year, 1, 1);
        var categories = reader.read(ownerUserId, from, from.plusYears(1));
        List<BigDecimal> income = new ArrayList<>(Collections.nCopies(12, BigDecimal.ZERO));
        List<BigDecimal> expenses = new ArrayList<>(Collections.nCopies(12, BigDecimal.ZERO));
        for (var category : categories) {
            var totals = category.kind() == Kind.RECEITA ? income : expenses;
            for (int month = 0; month < 12; month++) {
                totals.set(month, totals.get(month).add(category.months().get(month)));
            }
        }
        List<BigDecimal> results = new ArrayList<>();
        for (int month = 0; month < 12; month++) {
            results.add(income.get(month).subtract(expenses.get(month)));
        }
        return new AnnualOverview(year, categories, income, expenses, results);
    }

    @Transactional(readOnly = true)
    public List<AnnualCategoryItem> items(int ownerUserId, int year, int categoryId) {
        validateYear(year);
        LocalDate from = LocalDate.of(year, 1, 1);
        return reader.readItems(ownerUserId, categoryId, from, from.plusYears(1));
    }

    private void validateYear(int year) {
        if (year < 1 || year > 9998) {
            throw new IllegalArgumentException("Ano fora do intervalo permitido");
        }
    }
}
