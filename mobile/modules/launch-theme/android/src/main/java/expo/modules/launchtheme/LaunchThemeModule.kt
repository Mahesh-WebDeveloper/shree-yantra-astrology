package expo.modules.launchtheme

import android.content.res.Resources
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LaunchThemeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LaunchTheme")

    Function("setLight") { light: Boolean ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val activity = appContext.currentActivity
        activity?.runOnUiThread {
          activity.splashScreen.setSplashScreenTheme(
            if (light) R.style.ShreeYantraLightSplash else Resources.ID_NULL
          )
        }
      }
    }
  }
}
