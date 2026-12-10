package project.smartfinance.api.summary;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import project.smartfinance.application.summary.AnnualOverviews;
import project.smartfinance.application.user.RegisteredUser;
import project.smartfinance.domain.summary.AnnualCategoryItem;
import project.smartfinance.domain.summary.AnnualOverview;

@RestController
@RequestMapping("/api/annual-overview")
class AnnualOverviewController {
    private final AnnualOverviews overviews;

    AnnualOverviewController(AnnualOverviews overviews) {
        this.overviews = overviews;
    }

    @GetMapping
    AnnualOverview get(@RequestParam int year, Authentication authentication) {
        int ownerId = ((RegisteredUser) authentication.getPrincipal()).id();
        return overviews.get(ownerId, year);
    }

    @GetMapping("/categories/{categoryId}/items")
    List<AnnualCategoryItem> items(@PathVariable int categoryId, @RequestParam int year,
            Authentication authentication) {
        int ownerId = ((RegisteredUser) authentication.getPrincipal()).id();
        return overviews.items(ownerId, year, categoryId);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    void invalidYear() {
    }
}
