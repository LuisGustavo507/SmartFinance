package project.smartfinance.application.summary;

import java.time.LocalDate;
import java.util.List;
import project.smartfinance.domain.summary.AnnualCategoryItem;
import project.smartfinance.domain.summary.AnnualCategoryRow;

public interface AnnualOverviewReader {
    List<AnnualCategoryRow> read(int ownerUserId, LocalDate from, LocalDate until);

    List<AnnualCategoryItem> readItems(int ownerUserId, int categoryId, LocalDate from, LocalDate until);
}
