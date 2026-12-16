const { withProjectBuildGradle } = require("expo/config-plugins");

// SDK 58 uses Kotlin 2.2.10. Auth 25 ships Kotlin 2.4 metadata which that
// compiler cannot read. Pin only Auth, for both the RN library and the app.
module.exports = config => withProjectBuildGradle(config, mod => {
  const gradle = mod.modResults;
  if (gradle.language !== "groovy") throw new Error("Expected an Android Groovy project");
  if (!gradle.contents.includes("// X1 Firebase Auth compatibility")) {
    gradle.contents += `
// X1 Firebase Auth compatibility
subprojects {
    configurations.configureEach {
        resolutionStrategy.force "com.google.firebase:firebase-auth:24.2.0"
    }
}
`;
  }
  return mod;
});
