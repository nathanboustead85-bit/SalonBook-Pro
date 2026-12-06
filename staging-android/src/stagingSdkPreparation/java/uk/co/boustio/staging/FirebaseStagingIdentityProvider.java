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
    private final IdentityRefreshGuard guard = new IdentityRefreshGuard();
    private final String approvedUid;
    private final SignInLifecycle lifecycle = new SignInLifecycle();
    FirebaseStagingIdentityProvider(FirebaseApp app, String approvedUid) {
        this.app = app;
        this.approvedUid = approvedUid;
    }
    /** Explicit sign-in; never called by the offline launcher. Caller owns and clears password input. */
    synchronized StagingIdentityAdapter.Identity signIn(String email, char[] password) throws Exception {
        try {
            if (!StagingBoundary.connectivityEnabled()) throw new IllegalStateException("Authentication disabled");
            lifecycle.requireReusable();
            if (!StagingIdentityPolicy.EMAIL.equals(email) || password == null || password.length == 0
                || !StagingIdentityPolicy.pinnedConfiguration(app.getOptions().getProjectId(), app.getOptions().getApplicationId(), approvedUid))
                throw new SecurityException("Unapproved sign-in");
            FirebaseAuth auth = FirebaseAuth.getInstance(app);
            guard.invalidate();
            auth.signOut();
            lifecycle.begin();
            try {
                var pending = auth.signInWithEmailAndPassword(email, new String(password));
                try {
                    Tasks.await(pending, 15, TimeUnit.SECONDS);
                } catch (java.util.concurrent.TimeoutException | InterruptedException e) {
                    lifecycle.abandon();
                    pending.addOnCompleteListener(Runnable::run, ignored -> auth.signOut());
                    if (e instanceof InterruptedException) Thread.currentThread().interrupt();
                    throw e;
                }
                lifecycle.complete();
                return refresh();
            } catch (Exception e) {
                lifecycle.signOut();
                guard.invalidate();
                auth.signOut();
                throw e;
            }
        } finally {
            if (password != null) java.util.Arrays.fill(password, '\0');
        }
    }
    @Override public synchronized StagingIdentityAdapter.Identity refresh() throws Exception {
        if (!StagingBoundary.connectivityEnabled()) throw new IllegalStateException("Authentication disabled");
        lifecycle.requireAuthenticated();
        if (!StagingIdentityPolicy.pinnedConfiguration(app.getOptions().getProjectId(), app.getOptions().getApplicationId(), approvedUid)) throw new SecurityException("Unapproved configuration");
        FirebaseAuth auth = FirebaseAuth.getInstance(app);
        try {
            FirebaseUser user = auth.getCurrentUser();
            if (user == null || !StagingIdentityPolicy.account(approvedUid,user.getUid(),user.getEmail(),user.isEmailVerified())) throw new SecurityException("Unapproved identity");
            long ticket = guard.begin(user.getUid());
            GetTokenResult token = Tasks.await(user.getIdToken(true), 15, TimeUnit.SECONDS);
            FirebaseUser current = auth.getCurrentUser();
            if (current == null || !StagingIdentityPolicy.account(approvedUid,current.getUid(),current.getEmail(),current.isEmailVerified()) || !StagingIdentityPolicy.token(approvedUid,current.getUid(),token.getClaims(),token.getExpirationTimestamp(),System.currentTimeMillis()/1000)) throw new SecurityException("Unapproved token");
            guard.verify(ticket,current.getUid());
            return new StagingIdentityAdapter.Identity("boustio-staging", approvedUid, true,
                token.getToken(), Math.multiplyExact(token.getExpirationTimestamp(),1000L));
        } catch (Exception e) { lifecycle.signOut(); guard.invalidate(); auth.signOut(); throw e; }
    }
    @Override public synchronized void signOut() {
        lifecycle.signOut();
        guard.invalidate();
        if (StagingBoundary.connectivityEnabled()) FirebaseAuth.getInstance(app).signOut();
    }
}
