package uk.co.boustio.staging;

import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GetTokenResult;
import com.google.android.gms.tasks.Tasks;
import java.util.concurrent.TimeUnit;

/** Compiled only in the disabled SDK preparation build. Server verification remains mandatory. */
final class FirebaseStagingIdentityProvider implements StagingIdentityAdapter.Provider {
    private final FirebaseApp app;
    private final String approvedUid;
    FirebaseStagingIdentityProvider(FirebaseApp app, String approvedUid) {
        this.app = app;
        this.approvedUid = approvedUid;
    }
    @Override public StagingIdentityAdapter.Identity refresh() throws Exception {
        if (!StagingBoundary.connectivityEnabled()) throw new IllegalStateException("Authentication disabled");
        if (!"boustio-staging".equals(app.getOptions().getProjectId())
            || !"1:1035453677284:android:4b32777b9725ed0303b6f1".equals(app.getOptions().getApplicationId())
            || approvedUid == null || approvedUid.isBlank()) throw new SecurityException("Unapproved configuration");
        FirebaseAuth auth = FirebaseAuth.getInstance(app);
        try {
            FirebaseUser user = auth.getCurrentUser();
            if (user == null || !approvedUid.equals(user.getUid())
                || !"owner-test@example.com".equals(user.getEmail()) || !user.isEmailVerified())
                throw new SecurityException("Unapproved identity");
            GetTokenResult token = Tasks.await(user.getIdToken(true), 15, TimeUnit.SECONDS);
            FirebaseUser current = auth.getCurrentUser();
            if (current == null || !approvedUid.equals(current.getUid())
                || !Boolean.TRUE.equals(token.getClaims().get("email_verified"))
                || !"owner-test@example.com".equals(token.getClaims().get("email"))
                || !"boustio-staging".equals(token.getClaims().get("aud"))
                || !"https://securetoken.google.com/boustio-staging".equals(token.getClaims().get("iss"))
                || !approvedUid.equals(token.getClaims().get("sub"))
                || token.getExpirationTimestamp() <= System.currentTimeMillis()/1000)
                throw new SecurityException("Unapproved token");
            return new StagingIdentityAdapter.Identity("boustio-staging", approvedUid, true,
                token.getToken(), Math.multiplyExact(token.getExpirationTimestamp(),1000L));
        } catch (Exception e) { auth.signOut(); throw e; }
    }
    @Override public void signOut() {
        if (StagingBoundary.connectivityEnabled()) FirebaseAuth.getInstance(app).signOut();
    }
}
