package expo.modules.jyotishivoice

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class JyotishiVoiceModule : Module() {
  private val voiceRequest = 23187
  private var pending: Promise? = null

  private fun finish(text: String? = null) {
    pending?.resolve(text)
    pending = null
  }

  override fun definition() = ModuleDefinition {
    Name("JyotishiVoice")
    AsyncFunction("listen") { language: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null || pending != null) {
        promise.resolve(null)
      } else {
        pending = promise
        try {
          activity.startActivityForResult(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
          }, voiceRequest)
        } catch (e: Exception) {
          pending = null
          promise.reject("VOICE_UNAVAILABLE", "Speech recognition unavailable", e)
        }
      }
    }.runOnQueue(Queues.MAIN)
    OnActivityResult { _, result ->
      if (result.requestCode == voiceRequest) {
        finish(if (result.resultCode == Activity.RESULT_OK)
          result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() else null)
      }
    }
    OnActivityDestroys { finish() }
  }
}
