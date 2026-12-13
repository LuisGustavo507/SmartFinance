package project.smartfinance.domain.summary;

import java.math.BigDecimal;

public record AnnualCategoryItem(String source, int id, String description,
        int month, BigDecimal amount, Integer seriesId) {
}
