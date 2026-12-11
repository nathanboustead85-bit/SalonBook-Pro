plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

val isolatedSigningFile = providers.environmentVariable("BOUSTIO_SIGNING_STORE_FILE").orNull
val isolatedStorePassword = providers.environmentVariable("BOUSTIO_SIGNING_STORE_PASSWORD").orNull
val isolatedKeyAlias = providers.environmentVariable("BOUSTIO_SIGNING_KEY_ALIAS").orNull
val isolatedKeyPassword = providers.environmentVariable("BOUSTIO_SIGNING_KEY_PASSWORD").orNull
val isolatedSigningReady = listOf(
    isolatedSigningFile, isolatedStorePassword, isolatedKeyAlias, isolatedKeyPassword
).all { !it.isNullOrBlank() }

android {
    signingConfigs {
        if (isolatedSigningReady) {
            create("boustioIsolatedTest") {
                storeFile = file(isolatedSigningFile!!)
                storePassword = isolatedStorePassword!!
                keyAlias = isolatedKeyAlias!!
                keyPassword = isolatedKeyPassword!!
            }
        }
    }
    namespace = "com.salonbook.pro"
    compileSdk = 35

    flavorDimensions += "environment"
    productFlavors {
        create("isolated") {
            dimension = "environment"
            applicationIdSuffix = ".isolated"
            versionNameSuffix = "-isolated-test"
            manifestPlaceholders["appDisplayName"] = "Boustio TEST"
        }
        create("networkEmulator") {
            dimension = "environment"
            applicationIdSuffix = ".networkemulator"
            versionNameSuffix = "-network-emulator"
            manifestPlaceholders["appDisplayName"] = "Boustio Emulator ONLY"
        }
        create("stagingPreview") {
            dimension = "environment"
            applicationIdSuffix = ".stagingpreview"
            versionNameSuffix = "-staging-preview"
            manifestPlaceholders["appDisplayName"] = "Boustio STAGING"
        }
        create("stagingAuth") {
            dimension = "environment"
            applicationIdSuffix = ".stagingauth"
            versionNameSuffix = "-staging-auth"
            manifestPlaceholders["appDisplayName"] = "Boustio STAGING Auth"
        }
        create("standard") {
            dimension = "environment"
            manifestPlaceholders["appDisplayName"] = "SalonBook Pro"
        }
    }

    defaultConfig {
        applicationId = "com.salonbook.pro"
        minSdk = 26
        targetSdk = 35
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        versionCode = 151
        versionName = "0.2.149"
    }

    buildTypes {
        getByName("debug") {
            if (isolatedSigningReady) {
                signingConfig = signingConfigs.getByName("boustioIsolatedTest")
            }
        }
    }

    sourceSets.getByName("networkEmulator").java.srcDir("src/networkEmulator/java")
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(
        platform("com.google.firebase:firebase-bom:34.4.0")
    )

    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")

    implementation("com.google.code.gson:gson:2.11.0")

    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    testImplementation("org.robolectric:robolectric:4.13")
}

// Use Maven Central's canonical HTTPS endpoint for Robolectric runtime SDKs.
tasks.withType<org.gradle.api.tasks.testing.Test>().configureEach {
    systemProperty("robolectric.dependency.repo.url", "https://maven-central.storage-download.googleapis.com/maven2")
    systemProperty("robolectric.dependency.repo.id", "central")
    systemProperty("robolectric.dependency.repo.username", "")
    systemProperty("robolectric.dependency.repo.password", "")
}

// No production Firebase configuration is permitted for the network emulator variant.
tasks.configureEach {
    if ((name.contains("NetworkEmulator") || name.contains("StagingPreview") || name.contains("StagingAuth")) && name.endsWith("GoogleServices")) enabled = false
}
