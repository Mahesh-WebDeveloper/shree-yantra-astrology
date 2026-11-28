package expo.modules.libraryaudio

import android.content.Context
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.ViewConfiguration
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.DefaultTimeBar
import kotlin.math.abs

@OptIn(UnstableApi::class)
class LibraryAudioTimeBar(context: Context, attrs: AttributeSet?) : DefaultTimeBar(context, attrs) {
  private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop
  private var pendingDown: MotionEvent? = null
  private var verticalDrag = false

  override fun onTouchEvent(event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        clearPendingTouch()
        verticalDrag = false
        if (!isEnabled) return false
        // Media3 claims the parent's touch stream as soon as it sees a down event.
        // Wait for horizontal intent so a downward swipe can still close the player.
        pendingDown = MotionEvent.obtain(event)
        return true
      }
      MotionEvent.ACTION_MOVE -> pendingDown?.let { down ->
        val dx = abs(event.x - down.x)
        val dy = abs(event.y - down.y)
        if (maxOf(dx, dy) <= touchSlop) return true
        verticalDrag = dy > dx
        if (verticalDrag) clearPendingTouch() else startScrubbing()
      }
      MotionEvent.ACTION_UP -> startScrubbing() // A tap still seeks.
      MotionEvent.ACTION_CANCEL -> {
        if (pendingDown != null || verticalDrag) {
          clearPendingTouch()
          verticalDrag = false
          return true
        }
      }
    }
    return verticalDrag || super.onTouchEvent(event)
  }

  override fun onDetachedFromWindow() {
    clearPendingTouch()
    super.onDetachedFromWindow()
  }

  private fun startScrubbing() {
    val down = pendingDown ?: return
    pendingDown = null
    try {
      super.onTouchEvent(down)
    } finally {
      down.recycle()
    }
  }

  private fun clearPendingTouch() {
    pendingDown?.recycle()
    pendingDown = null
  }
}
