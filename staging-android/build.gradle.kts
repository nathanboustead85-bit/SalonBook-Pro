plugins { id("com.android.application") }
android {
    namespace = "uk.co.boustio.staging"
    compileSdk = 35
    defaultConfig {
        applicationId = "uk.co.boustio.staging"
        minSdk = 26
        targetSdk = 35
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        versionCode = 1
        versionName = "0.0.1-disabled"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
dependencies { androidTestImplementation("androidx.test:runner:1.6.2"); androidTestImplementation("androidx.test:core:1.6.1"); androidTestImplementation("androidx.test.ext:junit:1.2.1"); testImplementation("junit:junit:4.13.2"); testImplementation("org.json:json:20240303") }
