package project.smartfinance.domain.summary;

import java.math.BigDecimal;
import java.util.List;

public record AnnualOverview(int year, List<AnnualCategoryRow> categories,
        List<BigDecimal> incomeTotals, List<BigDecimal> expenseTotals,
        List<BigDecimal> results) {
}
