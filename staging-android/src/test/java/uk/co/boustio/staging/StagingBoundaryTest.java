package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
public class StagingBoundaryTest {
    @Test public void identityIsSeparate() {
        assertEquals("uk.co.boustio.staging", StagingBoundary.APPLICATION_ID);
        assertEquals("boustio_staging_synthetic_v1", StagingBoundary.STORAGE_NAMESPACE);
    }
    @Test public void exactCandidateOnly() {
        assertTrue(StagingBoundary.candidateOrigin(StagingBoundary.CANDIDATE_ORIGIN));
        for(String value : new String[]{null,"http://boustio-staging.web.app","https://boustio-staging.web.app.evil.test","https://boustio-staging.web.app:443","https://boustio-staging.web.app/","https://boustio-staging.web.app?x=1","https://boustio-staging.web.app#x","https://user@boustio-staging.web.app","https://salonbook-pro-ad5ff.web.app"})
            assertFalse(StagingBoundary.candidateOrigin(value));
    }
    @Test public void evenCandidateCannotActivate() {
        assertFalse(StagingBoundary.connectivityEnabled());
        assertThrows(IllegalStateException.class, () -> StagingBoundary.approvedEndpoint(StagingBoundary.CANDIDATE_ORIGIN));
        assertThrows(IllegalStateException.class, () -> StagingBoundary.approvedEndpoint(null));
    }
}
