package project.smartfinance.application.entry;

/** A planned entry may only be moved into the current or a future business month. */
public class EntryExpectedDateException extends EntryValidationException {
    public EntryExpectedDateException() {
        super("invalid_expected_date", "A data prevista na edição deve ser do mês atual ou posterior.");
    }
}
