package expo.modules.panchangwidget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.widget.RemoteViews
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.*

private val types = listOf(DailyWidget::class.java, ClockWidget::class.java)
private fun Context.prefs() = getSharedPreferences("sy_daily_widget", Context.MODE_PRIVATE)
private fun ids(c: Context, type: Class<*>) =
  AppWidgetManager.getInstance(c).getAppWidgetIds(ComponentName(c, type))

class PanchangWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PanchangWidget")
    Function("active") {
      val c = requireNotNull(appContext.reactContext)
      types.any { ids(c, it).isNotEmpty() }
    }
    Function("pin") { large: Boolean ->
      val c = requireNotNull(appContext.reactContext)
      val manager = AppWidgetManager.getInstance(c)
      Build.VERSION.SDK_INT >= 26 && manager.isRequestPinAppWidgetSupported &&
        manager.requestPinAppWidget(ComponentName(c, if (large) types.first() else types.last()), null, null)
    }
    AsyncFunction("save") { value: String ->
      val c = requireNotNull(appContext.reactContext)
      c.prefs().edit().putString("cache",value).apply()
      render(c)
    }
  }
}

class DailyWidget : CalendarProvider()
class ClockWidget : CalendarProvider()

open class CalendarProvider : AppWidgetProvider() {
  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    render(context)
  }
}

private fun render(c: Context) {
  val alarm = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
  val refresh = PendingIntent.getBroadcast(c, 33, Intent(c, DailyWidget::class.java).setAction("sy.widget.tick"), PendingIntent.FLAG_IMMUTABLE)
  val providers = types.associateWith { ids(c,it) }.filterValues { it.isNotEmpty() }
  if (providers.isEmpty()) {
    alarm.cancel(refresh)
    return
  }
  val data = runCatching { JSONObject(c.prefs().getString("cache","") ?: "") }.getOrElse { JSONObject() }
  val hi = data.optBoolean("hi",true)
  fun tr(h:String,e:String) = if (hi) h else e
  val now = System.currentTimeMillis()
  fun format(pattern:String, time:Long) = SimpleDateFormat(pattern, Locale.US).apply {
    timeZone = TimeZone.getTimeZone("Asia/Kolkata")
  }.format(Date(time))
  val today = format("dd/MM/yyyy",now)
  val day = data.optJSONObject(today)
  val slots = data.optJSONArray("slots")
  var active: JSONObject? = null
  var next: JSONObject? = null
  if (slots != null) for (i in 0 until slots.length()) {
    val slot = slots.getJSONObject(i)
    if (slot.getLong("start") <= now && now < slot.getLong("end")) active = slot
    if (slot.getLong("start") > now && slot.optBoolean("good")) { next = slot; break }
  }
  val events = data.optJSONArray("events")
  val event = events?.let { list -> (0 until list.length()).map { list.getJSONObject(it) }
    .firstOrNull { it.getLong("until") > now } }
  val open = tr("ऐप खोलकर अपडेट करें","Open app to update")
  val launch = c.packageManager.getLaunchIntentForPackage(c.packageName) ?: return
  val tap = PendingIntent.getActivity(c, 34, launch, PendingIntent.FLAG_IMMUTABLE)
  val calendar = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"))
  val mantras = listOf("ॐ सूर्याय नमः","ॐ नमः शिवाय","ॐ हनुमते नमः","ॐ गं गणपतये नमः","ॐ गुरवे नमः","ॐ श्रीं महालक्ष्म्यै नमः","ॐ शं शनैश्चराय नमः")
  val mantra = mantras[calendar.get(Calendar.DAY_OF_WEEK)-1]
  calendar.add(Calendar.DATE,1)
  calendar.set(Calendar.HOUR_OF_DAY,0)
  calendar.set(Calendar.MINUTE,0)
  calendar.set(Calendar.SECOND,0)
  val update = minOf(calendar.timeInMillis, active?.optLong("end") ?: Long.MAX_VALUE)
  val nextLine = next?.let {
    val start = it.getLong("start")
    val tomorrow = if (format("dd/MM/yyyy",start) != today) tr("कल ","Tomorrow ") else ""
    val name = it.getString("name")
    val title = if (hi && name=="शुभ") "अगला शुभ समय" else tr("अगला शुभ","Next good")+" · "+name
    "✦  "+title+"  "+tomorrow+format("h:mm a",start)
  } ?: open
  for ((type, widgets) in providers) {
    val large = type == DailyWidget::class.java
    val view = RemoteViews(c.packageName, if (large) R.layout.sy_daily else R.layout.sy_clock)
    fun show(id:Int,text:String) = view.setTextViewText(id,text)
    view.setOnClickPendingIntent(R.id.sy_root,tap)
    show(R.id.sy_city,format("dd MMM",now)+"  ·  "+data.optString("city","IST"))
    show(R.id.sy_now,active?.getString("name") ?: tr("चौघड़िया","Choghadiya"))
    show(R.id.sy_tag,tr("अभी","NOW"))
    show(R.id.sy_time,active?.let { format("h:mm a",it.getLong("start"))+" – "+format("h:mm a",it.getLong("end")) } ?: "Shree Yantra")
    show(R.id.sy_next,nextLine)
    if (large) {
      show(R.id.sy_tithiLabel,tr("तिथि","Tithi"))
      show(R.id.sy_nakLabel,tr("नक्षत्र","Nakshatra"))
      show(R.id.sy_tithi, day?.optString("tithi") ?: "—")
      show(R.id.sy_nak, day?.optString("nak") ?: "—")
      show(R.id.sy_dawn, day?.let { tr("सूर्योदय","Sunrise")+"  ·  "+it.optString("sunrise")+" IST" } ?: open)
      show(R.id.sy_mantraLabel,tr("मंत्र   ","Mantra   "))
      show(R.id.sy_mantra,mantra)
      show(R.id.sy_festLabel,tr("पर्व   ","Festival   "))
      show(R.id.sy_fest,event?.getString("label") ?: tr("पंचांग देखें","View calendar"))
    }
    AppWidgetManager.getInstance(c).updateAppWidget(widgets,view)
  }
  alarm.set(AlarmManager.RTC, update+1000, refresh)
}
