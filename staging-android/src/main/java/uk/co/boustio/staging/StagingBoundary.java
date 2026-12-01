package uk.co.boustio.staging;
import java.net.URI;
public final class StagingBoundary {
    private StagingBoundary() {}
    public static final String APPLICATION_ID = "uk.co.boustio.staging";
    public static final String STORAGE_NAMESPACE = "boustio_staging_synthetic_v1";
    public static final String CANDIDATE_ORIGIN = "https://boustio-staging.web.app";
    public static boolean candidateOrigin(String value) {
        try {
            URI uri = URI.create(value);
            return CANDIDATE_ORIGIN.equals(value) && "https".equals(uri.getScheme())
                && "boustio-staging.web.app".equals(uri.getHost())
                && uri.getPort() == -1 && uri.getRawUserInfo() == null
                && uri.getRawQuery() == null && uri.getRawFragment() == null;
        } catch (RuntimeException e) { return false; }
    }
    public static boolean connectivityEnabled() { return false; }
    public static URI approvedEndpoint(String origin) {
        throw new IllegalStateException("Staging connectivity not approved");
    }
}
