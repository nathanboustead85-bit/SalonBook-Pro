package uk.co.boustio.staging;
import java.util.Set;
/** Synthetic policy fixtures only; never a source of authenticated identity. */
public final class SessionPolicy {
    private SessionPolicy() {}
    public enum Action { READ_CALENDAR, READ_CUSTOMERS, CREATE, AMEND, CANCEL }
    public enum Role { OWNER, EMPLOYEE, CUSTOMER }
    public record Fixture(String project, String uid, String business, Role role,
                          boolean verified, boolean revoked, long expiresAt, Set<Action> grants) {
        public Fixture { grants = grants == null ? Set.of() : Set.copyOf(grants); }
    }
    public static boolean eligible(Fixture s, String business, Action action, long now) {
        if (s == null || action == null || now < 0 || !s.verified() || s.revoked()
            || !"boustio-staging".equals(s.project()) || s.expiresAt() <= now
            || s.uid() == null || !s.uid().matches("[A-Za-z0-9-]{1,80}")
            || business == null || !Set.of("demo-boustio","kody-blends").contains(business)
            || !business.equals(s.business())) return false;
        if (s.role() == Role.OWNER) return true;
        return s.role() == Role.EMPLOYEE && s.grants().contains(action);
    }
    public static void dispatch(Fixture s, String business, Action action, long now) {
        throw new IllegalStateException("Staging authentication and transport disabled");
    }
}
