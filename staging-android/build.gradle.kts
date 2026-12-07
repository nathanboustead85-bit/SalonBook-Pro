plugins { id("com.android.application") }
android {
    namespace = "uk.co.boustio.staging"
    compileSdk = 35
    defaultConfig {
        applicationId = if (project.hasProperty("signatureDemoPackage")) "uk.co.boustio.signaturedemo" else "uk.co.boustio.staging"
        minSdk = 26
        targetSdk = 35
        testInstrumentationRunner = if (project.hasProperty("platformLifecycle")) "uk.co.boustio.staging.PlatformLifecycleRunner" else "androidx.test.runner.AndroidJUnitRunner"
        versionCode = 1
        versionName = "0.0.1-disabled"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
if (project.hasProperty("signatureDemoPackage")) {
    require(!project.hasProperty("firebaseEmulatorInstrumentation") && !project.hasProperty("stagingSdkPreparation"))
    android.sourceSets.getByName("debug").manifest.srcFile("src/signatureDemo/AndroidManifest.xml")
}
if (project.hasProperty("platformLifecycle")) {
    android.sourceSets.getByName("androidTest").java.setSrcDirs(listOf("src/platformLifecycleTest/java"))
}
dependencies { if (!project.hasProperty("platformLifecycle")) { androidTestImplementation("androidx.test:runner:1.6.2"); androidTestImplementation("androidx.test:core:1.6.1"); androidTestImplementation("androidx.test.ext:junit:1.2.1"); }; testImplementation("junit:junit:4.13.2"); testImplementation("org.json:json:20240303") }

// Firebase SDK is confined to instrumentation tests, never the offline APK.
if (project.hasProperty("firebaseEmulatorInstrumentation")) {
    dependencies { debugImplementation("com.google.firebase:firebase-auth:23.2.1") }
    android.sourceSets.getByName("debug").java.srcDir("src/firebaseEmulator/java")
    android.sourceSets.getByName("debug").manifest.srcFile("src/firebaseEmulator/AndroidManifest.xml")
} else {
    android.sourceSets.getByName("androidTest").java.exclude("**/FirebaseEmulatorIdentityTest.java", "**/UnifiedCalendarRefreshTest.java")
}

 // Separate SDK preparation build; no network permission or Firebase auto-init.
if (project.hasProperty("stagingSdkPreparation")) {
    require(!project.hasProperty("firebaseEmulatorInstrumentation"))
    dependencies { debugImplementation("com.google.firebase:firebase-auth:23.2.1") }
    android.sourceSets.getByName("debug").java.srcDir("src/stagingSdkPreparation/java")
    android.sourceSets.getByName("androidTest").java.srcDir("src/stagingSdkPreparationTest/java")
    android.sourceSets.getByName("debug").manifest.srcFile("src/stagingSdkPreparation/AndroidManifest.xml")
}
