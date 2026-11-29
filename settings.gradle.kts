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
                includeGroup("org.json")
                includeGroup("org.robolectric")
                includeGroup("org.hamcrest")
                includeGroup("org.bouncycastle")
                includeGroup("com.google.auto.value")
                includeGroup("org.ow2.asm")
                includeGroup("com.almworks.sqlite4java")
                includeGroup("com.ibm.icu")
            }
        }
        google()
        mavenCentral()
    }
}
rootProject.name = "SalonBookPro"
include(":app")
