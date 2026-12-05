package uk.co.boustio.staging;

import android.content.Context;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import java.util.Arrays;

/** Explicit, disabled-by-default staging bootstrap. Never initializes the default Firebase app. */
final class StagingFirebaseBootstrap implements AutoCloseable {
    private static final String NAME = "boustio-isolated-staging";
    private final FirebaseApp app;
    private final FirebaseStagingIdentityProvider provider;
    private final StagingSession session = new StagingSession();
    private boolean closed;

    static StagingFirebaseBootstrap open(Context context, String apiKey) {
        if (!StagingBoundary.connectivityEnabled()) throw new IllegalStateException("Staging disabled");
        if (context == null || !StagingBoundary.APPLICATION_ID.equals(context.getPackageName())
            || apiKey == null || !apiKey.matches("AIza[A-Za-z0-9_-]{35}"))
            throw new SecurityException("Invalid staging configuration");
        FirebaseOptions options = new FirebaseOptions.Builder()
            .setProjectId(StagingIdentityPolicy.PROJECT)
            .setApplicationId(StagingIdentityPolicy.APP)
            .setApiKey(apiKey).build();
        FirebaseApp app = FirebaseApp.initializeApp(context.getApplicationContext(), options, NAME);
        return new StagingFirebaseBootstrap(app);
    }

    private StagingFirebaseBootstrap(FirebaseApp app) {
        this.app = app;
        provider = new FirebaseStagingIdentityProvider(app, StagingIdentityPolicy.APPROVED_STAGING_UID);
    }

    synchronized void signIn(String email, char[] password) throws Exception {
        session.clear();
        try {
            requireOpen();
            StagingIdentityAdapter.Identity identity = provider.signIn(email, password);
            session.install(identity.token(), identity.expiresAtMillis(), System.currentTimeMillis());
        } catch (Exception e) {
            session.clear();
            if (!closed) provider.signOut();
            throw e;
        } finally {
            if (password != null) Arrays.fill(password, '\0');
        }
    }

    private void requireOpen() {
        if (closed || !StagingBoundary.connectivityEnabled()) throw new IllegalStateException("Staging disabled");
    }

    @Override public synchronized void close() {
        session.clear();
        if (closed) return;
        closed = true;
        try { provider.signOut(); } finally { app.delete(); }
    }
}
