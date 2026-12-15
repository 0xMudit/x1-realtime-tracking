const { withAppBuildGradle } = require("expo/config-plugins");

// Run after the Android Crashlytics plugin has registered its extension.
module.exports = (config) => withAppBuildGradle(config, (mod) => {
  const file = mod.modResults;
  if (file.language !== "groovy") throw new Error("Expected Android Groovy build file");
  if (!file.contents.includes("// X1 native crash symbols")) {
    file.contents += `
// X1 native crash symbols
plugins.withId("com.google.firebase.crashlytics") {
    android.buildTypes.release {
        firebaseCrashlytics {
            nativeSymbolUploadEnabled true
            unstrippedNativeLibsDir "build/intermediates/merged_native_libs/release/mergeReleaseNativeLibs/out/lib"
        }
    }
}
`;
  }
  return mod;
});
