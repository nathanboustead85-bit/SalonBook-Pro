package uk.co.boustio.staging;
import java.util.Set;
import org.junit.Test;
import static org.junit.Assert.*;
import static uk.co.boustio.staging.SessionPolicy.*;
public class SessionPolicyTest {
    private Fixture fixture(Role role, boolean verified, boolean revoked, long expiry, String project) {
        return new Fixture(project,"synthetic-user","kody-blends",role,verified,revoked,expiry,Set.of(Action.READ_CALENDAR));
    }
    @Test public void ownerAndEmployeeScope() {
        assertTrue(eligible(fixture(Role.OWNER,true,false,200,"boustio-staging"),"kody-blends",Action.CANCEL,100));
        Fixture employee=fixture(Role.EMPLOYEE,true,false,200,"boustio-staging");
        assertTrue(eligible(employee,"kody-blends",Action.READ_CALENDAR,100));
        assertFalse(eligible(employee,"kody-blends",Action.CANCEL,100));
        assertFalse(eligible(employee,"demo-boustio",Action.READ_CALENDAR,100));
        assertFalse(eligible(fixture(Role.CUSTOMER,true,false,200,"boustio-staging"),"kody-blends",Action.READ_CALENDAR,100));
    }
    @Test public void invalidSessionsFailClosed() {
        for(Fixture s:new Fixture[]{null,fixture(Role.OWNER,false,false,200,"boustio-staging"),fixture(Role.OWNER,true,true,200,"boustio-staging"),fixture(Role.OWNER,true,false,100,"boustio-staging"),fixture(Role.OWNER,true,false,200,"salonbook-pro-ad5ff")})
            assertFalse(eligible(s,"kody-blends",Action.READ_CALENDAR,100));
    }
    @Test public void noDispatchEvenForEligibleOwner() {
        assertThrows(IllegalStateException.class,()->dispatch(fixture(Role.OWNER,true,false,200,"boustio-staging"),"kody-blends",Action.CREATE,100));
    }
}
