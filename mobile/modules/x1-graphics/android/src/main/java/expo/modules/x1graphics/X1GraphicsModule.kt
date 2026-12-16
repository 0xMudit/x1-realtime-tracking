package expo.modules.x1graphics

import android.app.ActivityManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class X1GraphicsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("X1Graphics")

    // Inspect the advertised capability before any native map surface exists.
    Constant("glesVersion") {
      val manager = appContext.reactContext?.getSystemService(ActivityManager::class.java)
      manager?.deviceConfigurationInfo?.reqGlEsVersion ?: 0
    }
  }
}
