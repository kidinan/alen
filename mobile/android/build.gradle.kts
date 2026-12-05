allprojects {
    repositories {
        // Two big lint jars (~90 MB) pre-downloaded with a resumable curl into ~/.m2 (slow/flaky Wi-Fi);
        // only this group is looked up there, everything else still comes from google()/mavenCentral().
        mavenLocal {
            content { includeGroup("com.android.tools.external.com-intellij") }
        }
        google()
        mavenCentral()
    }
}

val newBuildDir: Directory =
    rootProject.layout.buildDirectory
        .dir("../../build")
        .get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    val newSubprojectBuildDir: Directory = newBuildDir.dir(project.name)
    project.layout.buildDirectory.value(newSubprojectBuildDir)
}
subprojects {
    project.evaluationDependsOn(":app")
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
