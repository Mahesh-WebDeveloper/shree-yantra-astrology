package expo.modules.truecallerlogin

import android.content.Intent
import android.util.Log
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.FragmentActivity
import com.truecaller.android.sdk.oAuth.*
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Locale
import java.util.UUID

class TruecallerLoginModule : Module() {
  private var launcher: ActivityResultLauncher<Intent>? = null
  private var pending: Promise? = null
  private var state: String? = null
  private var verifier: String? = null

  private fun finish(result: Map<String, String>? = null) {
    val promise = pending
    pending = null
    launcher?.unregister()
    launcher = null
    verifier = null
    state = null
    promise?.resolve(result)
  }

  private val callback = object : TcOAuthCallback {
    override fun onSuccess(data: TcOAuthData) {
      val proof = verifier
      if (proof != null && state == data.state && data.authorizationCode.isNotBlank()) {
        finish(mapOf("code" to data.authorizationCode, "verifier" to proof))
      } else finish()
    }

    override fun onFailure(error: TcOAuthError) {
      if (error.errorCode !in setOf(2, 11, 14)) {
        Log.w("ShreeTruecaller", "Verification unavailable (SDK code ${error.errorCode})")
        pending?.reject("ERR_TRUECALLER_PROVIDER", "Truecaller sign-in unavailable", null)
        pending = null
      }
      finish()
    }
    override fun onVerificationRequired(error: TcOAuthError?) = finish()
  }

  private fun initialize(activity: FragmentActivity): Boolean {
    if (activity.getString(R.string.shree_truecaller_client_id).isBlank()) return false
    TcSdk.init(TcSdkOptions.Builder(activity, callback)
      .sdkOptions(TcSdkOptions.OPTION_VERIFY_ONLY_TC_USERS)
      .consentMode(TcSdkOptions.CONSENT_MODE_BOTTOMSHEET)
      .consentHeadingOption(TcSdkOptions.SDK_CONSENT_HEADING_LOG_IN_TO)
      .footerType(TcSdkOptions.FOOTER_TYPE_ANOTHER_METHOD)
      .ctaText(TcSdkOptions.CTA_TEXT_PROCEED)
      .build())
    return TcSdk.getInstance().isOAuthFlowUsable
  }

  override fun definition() = ModuleDefinition {
    Name("TruecallerLogin")
    AsyncFunction("isAvailable") {
      val activity = appContext.currentActivity as? FragmentActivity
      activity != null && runCatching { initialize(activity) }.getOrDefault(false)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("authorize") { language: String, promise: Promise ->
      val activity = appContext.currentActivity as? FragmentActivity
      if (pending != null || activity == null) {
        promise.resolve(null)
      } else {
        pending = promise
        try {
          if (!initialize(activity)) {
            finish()
          } else {
            val sdk = TcSdk.getInstance()
            val requestState = UUID.randomUUID().toString()
            val proof = CodeVerifierUtil.generateRandomCodeVerifier()
            state = requestState
            verifier = proof
            sdk.setOAuthState(requestState)
            sdk.setCodeChallenge(requireNotNull(CodeVerifierUtil.getCodeChallenge(proof)))
            sdk.setOAuthScopes(arrayOf("openid", "phone"))
            sdk.setLocale(Locale.forLanguageTag(language))
            val resultLauncher = activity.activityResultRegistry.register("sy-truecaller-" + requestState, ActivityResultContracts.StartActivityForResult()) { result ->
              val handled = runCatching { sdk.onActivityResultObtained(activity, result.resultCode, result.data) }
              if (handled.getOrDefault(false) == false) finish()
            }
            launcher = resultLauncher
            sdk.getAuthorizationCode(activity, resultLauncher)
          }
        } catch (e: Exception) {
          Log.w("ShreeTruecaller", "Could not open consent: ${e.javaClass.simpleName} at ${e.stackTrace.firstOrNull()}")
          pending?.reject("ERR_TRUECALLER_LAUNCH", "Could not open Truecaller", null)
          pending = null
          finish()
        }
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityDestroys { finish(); TcSdk.clear() }
  }
}
