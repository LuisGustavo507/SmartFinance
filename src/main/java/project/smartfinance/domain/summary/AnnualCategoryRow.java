package project.smartfinance.domain.summary;

import java.math.BigDecimal;
import java.util.List;
import project.smartfinance.domain.category.Category.Kind;

public record AnnualCategoryRow(int categoryId, String categoryName, Kind kind,
        List<BigDecimal> months) {
}
