package project.smartfinance.application.entry;

/** User-facing business validation message, not an arbitrary exception detail. */
public class EntryValidationException extends IllegalArgumentException {
    private final String code;

    public EntryValidationException(String message) {
        this("invalid_entry", message);
    }

    protected EntryValidationException(String code, String message) {
        super(message);
        this.code = code;
    }

    public String code() {
        return code;
    }
}
