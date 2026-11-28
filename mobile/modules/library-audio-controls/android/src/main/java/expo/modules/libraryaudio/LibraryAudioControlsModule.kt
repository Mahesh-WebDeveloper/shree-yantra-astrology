package expo.modules.libraryaudio

import androidx.annotation.OptIn
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.sharedobjects.SharedRef

@OptIn(UnstableApi::class)
class LibraryAudioControlsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LibraryAudioControls")

    View(LibraryAudioControlsView::class) {
      Events("onPlaybackRequest", "onTrackStep")

      Prop("player") { view: LibraryAudioControlsView, player: SharedRef<*>? ->
        view.setAudioPlayer(player?.ref as? Player)
      }

      Prop("canStep") { view: LibraryAudioControlsView, canStep: Boolean ->
        view.setTrackNavigationEnabled(canStep)
      }

      Prop("foreground") { view: LibraryAudioControlsView, color: String ->
        view.setForegroundColor(color)
      }

      Prop("secondary") { view: LibraryAudioControlsView, color: String ->
        view.setSecondaryColor(color)
      }

      Prop("trackColor") { view: LibraryAudioControlsView, color: String ->
        view.setTrackColor(color)
      }

      OnViewDestroys { view ->
        view.setAudioPlayer(null)
      }
    }
  }
}
