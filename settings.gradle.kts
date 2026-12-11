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
                includeGroup("io.grpc")
                includeGroup("org.jetbrains.kotlin")
                includeGroup("com.google.guava")
                includeGroup("com.google.protobuf")
                includeGroup("org.checkerframework")
                includeModule("org.sonatype.oss", "oss-parent")
                if ((providers.gradleProperty("firebaseEmulatorInstrumentation").isPresent || providers.gradleProperty("stagingSdkPreparation").isPresent)) {
                    includeGroup("org.jetbrains.kotlinx")
                    includeGroup("org.jetbrains")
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
