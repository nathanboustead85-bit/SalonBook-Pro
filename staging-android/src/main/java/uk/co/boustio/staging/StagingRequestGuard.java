package uk.co.boustio.staging;
import java.net.URI;
/** Validates the complete proposed HTTPS request before any future transport is permitted. */
final class StagingRequestGuard {
    private StagingRequestGuard(){}
    static boolean valid(CalendarTransport.Request r){
        return r!=null && URI.create(StagingBoundary.CANDIDATE_ORIGIN+"/api/business-setup?calendar=1").equals(r.uri())
            && r.authorization()!=null && r.authorization().length()<=16391
            && r.authorization().matches("Bearer [A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+")
            && r.timeoutMillis()==5000 && r.maxBytes()==1048576 && !r.followRedirects();
    }
    static CalendarTransport.Response disabledExchange(CalendarTransport.Request r){
        if(!valid(r))throw new IllegalArgumentException("Invalid staging request");
        throw new IllegalStateException("Staging connectivity not approved");
    }
}
