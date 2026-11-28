package expo.modules.libraryaudio

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.view.LayoutInflater
import android.widget.ImageButton
import android.widget.TextView
import androidx.annotation.OptIn
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.util.Util
import androidx.media3.ui.DefaultTimeBar
import androidx.media3.ui.PlayerView
import androidx.media3.ui.R as Media3R
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

@OptIn(UnstableApi::class)
class LibraryAudioControlsView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true

  private val onPlaybackRequest by EventDispatcher()
  private val onTrackStep by EventDispatcher()
  private var audioPlayer: Player? = null

  private val controls = LayoutInflater.from(context).inflate(R.layout.library_audio_player, this, false) as PlayerView
  private val progress = controls.findViewById<DefaultTimeBar>(Media3R.id.exo_progress)
  private val position = controls.findViewById<TextView>(Media3R.id.exo_position)
  private val duration = controls.findViewById<TextView>(Media3R.id.exo_duration)
  private val previous = controls.findViewById<ImageButton>(R.id.library_previous)
  private val next = controls.findViewById<ImageButton>(R.id.library_next)
  private val skipBack = controls.findViewById<ImageButton>(Media3R.id.exo_rew)
  private val skipForward = controls.findViewById<ImageButton>(Media3R.id.exo_ffwd)

  init {
    addView(controls)
    setTrackNavigationEnabled(false)
    previous.setOnClickListener { onTrackStep(mapOf("forward" to false)) }
    next.setOnClickListener { onTrackStep(mapOf("forward" to true)) }
    controls.findViewById<ImageButton>(Media3R.id.exo_play_pause).setOnClickListener {
      // Expo Audio's play() manages audio focus and its background session.
      audioPlayer?.let { onPlaybackRequest(mapOf("play" to Util.shouldShowPlayButton(it))) }
    }
  }

  fun setAudioPlayer(player: Player?) {
    audioPlayer = player
    if (isAttachedToWindow) controls.player = player
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    controls.player = audioPlayer
    controls.showController()
  }

  override fun onDetachedFromWindow() {
    controls.player = null
    super.onDetachedFromWindow()
  }

  fun setTrackNavigationEnabled(enabled: Boolean) {
    val alpha = if (enabled) 1f else 0.38f
    previous.isEnabled = enabled
    previous.alpha = alpha
    next.isEnabled = enabled
    next.alpha = alpha
  }

  fun setForegroundColor(color: String) {
    val value = Color.parseColor(color)
    val tint = ColorStateList.valueOf(value)
    previous.imageTintList = tint
    next.imageTintList = tint
    skipBack.imageTintList = tint
    skipForward.imageTintList = tint
    progress.setPlayedColor(value)
    progress.setScrubberColor(value)
  }

  fun setSecondaryColor(color: String) {
    val value = Color.parseColor(color)
    position.setTextColor(value)
    duration.setTextColor(value)
    progress.setBufferedColor(value)
  }

  fun setTrackColor(color: String) {
    progress.setUnplayedColor(Color.parseColor(color))
  }
}
