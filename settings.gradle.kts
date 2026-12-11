pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        exclusiveContent {
            forRepository {
                maven {
                    name = "GoogleCentralGsonMirror"
                    url = uri("https://maven-central.storage-download.googleapis.com/maven2")
                }
            }
            filter {
                includeGroup("com.google.code.gson")
                includeGroup("com.google.errorprone")
                includeGroup("junit")
                includeGroup("org.hamcrest")
                includeGroup("org.json")
                includeGroup("org.robolectric")
                includeModule("io.grpc", "grpc-android")
                if ((providers.gradleProperty("firebaseEmulatorInstrumentation").isPresent || providers.gradleProperty("stagingSdkPreparation").isPresent)) {
                    includeGroup("org.jetbrains.kotlin")
                    includeGroup("org.jetbrains.kotlinx")
                    includeGroup("org.jetbrains")
                    includeModule("com.google.guava", "listenablefuture")
                    includeModule("com.google.guava", "guava-parent")
                    includeModule("org.sonatype.oss", "oss-parent")
                }
            }
        }
        google()
        mavenCentral()
    }
}
rootProject.name = "SalonBookPro"
include(":app")

include(":staging-android")
