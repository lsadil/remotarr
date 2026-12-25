package dev.adil.remotarr

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Background watcher: every 30 s it asks qBittorrent which torrents finished and
 * Jellyfin which episodes/movies are new, and posts a notification for each.
 *
 * It is a foreground service so Android keeps the process alive (and doesn't freeze
 * it) while the app is closed. The web view and the Rust side don't run then, so it
 * does its own small HTTP calls. Settings come from the web UI through
 * [MainActivity]'s JS bridge ([configure]) and are kept in SharedPreferences, so the
 * service can restart on its own after a reboot or an app update ([BootReceiver]).
 */
class WatchService : Service() {
  companion object {
    private const val TAG = "RemotarrWatch"
    private const val PREFS = "watch"
    private const val INTERVAL_MS = 30_000L
    private const val FG_ID = 1
    private const val CH_WATCH = "watcher"
    private const val CH_DL = "downloads"
    private const val CH_LIB = "library"
    /** Intent extra telling the web UI which tab to open when a notification is tapped. */
    const val EXTRA_VIEW = "view"

    private fun prefs(ctx: Context): SharedPreferences =
      ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun SharedPreferences.str(k: String) = getString(k, "") ?: ""
    private fun SharedPreferences.watchDownloads() =
      getBoolean("notifyDownloads", false) && str("qbitUrl").isNotEmpty()
    private fun SharedPreferences.watchJellyfin() =
      getBoolean("notifyJellyfin", false) && str("jellyfinUrl").isNotEmpty() && str("jellyfinKey").isNotEmpty()

    /** Save the settings sent by the web UI, then start or stop the service to match. */
    fun configure(ctx: Context, json: String) {
      val o = JSONObject(json)
      prefs(ctx).edit().apply {
        for (k in listOf("qbitUrl", "qbitUser", "qbitPass", "jellyfinUrl", "jellyfinKey")) {
          putString(k, o.optString(k, "").trim())
        }
        putBoolean("notifyDownloads", o.optBoolean("notifyDownloads"))
        putBoolean("notifyJellyfin", o.optBoolean("notifyJellyfin"))
      }.apply()
      sync(ctx)
    }

    /** Run the service if any notification is turned on (and its server is set up). */
    fun sync(ctx: Context) {
      val p = prefs(ctx)
      val intent = Intent(ctx, WatchService::class.java)
      try {
        if (p.watchDownloads() || p.watchJellyfin()) ContextCompat.startForegroundService(ctx, intent)
        else ctx.stopService(intent)
      } catch (e: Exception) {
        Log.w(TAG, "can't start the watcher: $e")
      }
    }
  }

  private val lock = Object()
  @Volatile private var running = false
  private var worker: Thread? = null

  /** qBittorrent session: settings key (url|user|pass) to SID cookie. */
  @Volatile private var qbSession: Pair<String, String>? = null
  /** Settings key whose login failed: don't retry it (qBittorrent bans after repeated failures). */
  @Volatile private var qbRejected: String? = null
  /** Jellyfin settings key (url|apiKey) to the user id used for item queries. */
  @Volatile private var jfUser: Pair<String, String>? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    createChannels()
    // Must happen within seconds of startForegroundService, even if we stop right after.
    ServiceCompat.startForeground(
      this, FG_ID, watchNotification(),
      if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
    )
    val p = prefs(this)
    if (!p.watchDownloads() && !p.watchJellyfin()) {
      stopSelf()
      return START_NOT_STICKY
    }
    qbRejected = null // settings may have been fixed: allow one new login attempt
    if (worker == null) {
      running = true
      worker = Thread(::loop, "remotarr-watch").apply { isDaemon = true; start() }
    } else {
      synchronized(lock) { lock.notifyAll() } // check right away with the new settings
    }
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    synchronized(lock) { lock.notifyAll() }
    super.onDestroy()
  }

  private fun loop() {
    while (running) {
      val p = prefs(this)
      if (p.watchDownloads()) {
        try { checkDownloads(p) } catch (e: Exception) { Log.w(TAG, "qBittorrent: $e") }
      }
      if (p.watchJellyfin()) {
        try { checkJellyfin(p) } catch (e: Exception) { Log.w(TAG, "Jellyfin: $e") }
      }
      synchronized(lock) { if (running) lock.wait(INTERVAL_MS) }
    }
  }

  // ------------------------------------------------------------------ qBittorrent

  private fun checkDownloads(p: SharedPreferences) {
    val base = p.str("qbitUrl").trimEnd('/')
    val key = "$base|${p.str("qbitUser")}|${p.str("qbitPass")}"
    if (qbRejected == key) return
    val list = { cookie: String ->
      http("$base/api/v2/torrents/info", headers = mapOf("Referer" to base, "Cookie" to cookie))
    }
    var r = list(qbSession?.takeIf { it.first == key }?.second ?: qbLogin(p, base, key))
    if (r.code == 403) r = list(qbLogin(p, base, key)) // session expired
    check(r.code == 200) { "HTTP ${r.code}" }

    // Remember which torrents were incomplete at the last check (persisted, so a
    // torrent that finished while the service was dead is still reported).
    // The first check for a server only records that state.
    val pending = p.getStringSet("qbPending", null)
    val first = pending == null || p.getString("qbSeedFor", null) != base
    val torrents = JSONArray(r.body)
    val incomplete = HashSet<String>()
    val finished = ArrayList<Pair<String, String>>()
    for (i in 0 until torrents.length()) {
      val t = torrents.getJSONObject(i)
      val hash = t.optString("hash")
      if (t.optDouble("progress", 0.0) < 1.0) incomplete += hash
      else if (!first && pending!!.contains(hash)) finished += hash to t.optString("name")
    }
    p.edit().putStringSet("qbPending", incomplete).putString("qbSeedFor", base).apply()
    if (first) Log.i(TAG, "qBittorrent: watching ${torrents.length()} torrents, ${incomplete.size} incomplete")
    else Log.d(TAG, "qBittorrent: ${torrents.length()} torrents, ${incomplete.size} incomplete, ${finished.size} finished")
    for ((hash, name) in finished) {
      notify(hash.hashCode(), CH_DL, R.drawable.ic_stat_download_done, "Download finished", name, "downloads")
    }
  }

  /** Log in; returns the session cookie ("name=value") to send back. */
  private fun qbLogin(p: SharedPreferences, base: String, key: String): String {
    val form = "username=${enc(p.str("qbitUser"))}&password=${enc(p.str("qbitPass"))}"
    val r = http("$base/api/v2/auth/login", "POST", mapOf("Referer" to base), form)
    if (r.code == 403 || r.body.trim() == "Fails.") {
      qbRejected = key
      error(if (r.code == 403) "this device is banned after failed logins" else "wrong username or password")
    }
    check(r.code in 200..299) { "login: HTTP ${r.code}" } // qBittorrent 5 answers 204
    // The cookie is "SID" in older versions, "QBT_SID_<port>" in newer ones. None at all
    // when qBittorrent skips authentication for this network: then send nothing.
    val cookie = r.cookies.map { it.substringBefore(';').trim() }
      .firstOrNull { it.substringBefore('=').let { n -> n == "SID" || n.startsWith("QBT_SID") } }
      ?: r.cookies.firstOrNull()?.substringBefore(';')?.trim() ?: ""
    qbSession = key to cookie
    return cookie
  }

  // ------------------------------------------------------------------ Jellyfin

  private fun checkJellyfin(p: SharedPreferences) {
    val base = p.str("jellyfinUrl").trimEnd('/')
    val auth = mapOf("Authorization" to "MediaBrowser Token=\"${p.str("jellyfinKey")}\"")
    val key = "$base|${p.str("jellyfinKey")}"
    val userId = jfUser?.takeIf { it.first == key }?.second ?: jellyfinUser(base, auth).also { jfUser = key to it }

    val q = "userId=$userId&IncludeItemTypes=Episode,Movie&Recursive=true&SortBy=DateCreated&SortOrder=Descending" +
      "&Limit=40&Fields=DateCreated&EnableImages=false&EnableUserData=false"
    val r = http("$base/Items?$q", headers = auth)
    if (r.code == 401) error("API key rejected")
    check(r.code == 200) { "HTTP ${r.code}" }
    val items = JSONObject(r.body).getJSONArray("Items")

    // New = an id missing from the last check's 40 most recent items. The first check
    // for a server only records them.
    val seen = p.getStringSet("jfSeen", null)
    val first = seen == null || p.getString("jfSeedFor", null) != key
    val ids = HashSet<String>()
    val fresh = ArrayList<JSONObject>()
    for (i in 0 until items.length()) {
      val it = items.getJSONObject(i)
      val id = it.optString("Id")
      ids += id
      if (!first && !seen!!.contains(id)) fresh += it
    }
    p.edit().putStringSet("jfSeen", ids).putString("jfSeedFor", key).apply()
    if (first) Log.i(TAG, "Jellyfin: watching, ${ids.size} recent items recorded")
    else Log.d(TAG, "Jellyfin: ${ids.size} recent items, ${fresh.size} new")
    if (fresh.isEmpty()) return

    if (fresh.size > 8) { // a big import or a new library: one summary instead of a flood
      notify("jf-batch".hashCode(), CH_LIB, R.drawable.ic_stat_tv, "New on Jellyfin", "${fresh.size} new episodes and movies", "library")
      return
    }
    val (episodes, movies) = fresh.partition { it.optString("Type") == "Episode" }
    for ((_, eps) in episodes.groupBy { it.optString("SeriesId") }) {
      val sorted = eps.sortedWith(compareBy({ it.optInt("ParentIndexNumber") }, { it.optInt("IndexNumber") }))
      val text = if (sorted.size == 1) {
        val e = sorted[0]
        listOf(epCode(e), e.optString("Name")).filter { it.isNotEmpty() }.joinToString(" · ").ifEmpty { "New episode" }
      } else {
        "${sorted.size} new episodes: " + sorted.joinToString(", ") { epCode(it).ifEmpty { it.optString("Name") } }
      }
      val show = sorted[0].optString("SeriesName").ifEmpty { "New episode" }
      notify(("jf" + sorted[0].optString("Id")).hashCode(), CH_LIB, R.drawable.ic_stat_tv, show, text, "library")
    }
    for (m in movies) {
      val year = m.optInt("ProductionYear", 0).takeIf { it > 0 }?.let { " ($it)" } ?: ""
      notify(("jf" + m.optString("Id")).hashCode(), CH_LIB, R.drawable.ic_stat_tv, m.optString("Name") + year, "New movie on Jellyfin", "library")
    }
  }

  /** Item queries need a user: use an administrator (sees every library). */
  private fun jellyfinUser(base: String, auth: Map<String, String>): String {
    val r = http("$base/Users", headers = auth)
    if (r.code == 401) error("API key rejected")
    check(r.code == 200) { "users: HTTP ${r.code}" }
    val users = JSONArray(r.body)
    var pick: String? = null
    for (i in 0 until users.length()) {
      val u = users.getJSONObject(i)
      if (u.optJSONObject("Policy")?.optBoolean("IsAdministrator") == true) return u.getString("Id")
      if (pick == null) pick = u.optString("Id")
    }
    return pick ?: error("no Jellyfin user")
  }

  private fun epCode(e: JSONObject): String {
    if (!e.has("ParentIndexNumber") || !e.has("IndexNumber")) return ""
    return "S%02dE%02d".format(e.optInt("ParentIndexNumber"), e.optInt("IndexNumber"))
  }

  // ------------------------------------------------------------------ HTTP

  private class Resp(val code: Int, val body: String, val cookies: List<String>)

  private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

  private fun http(url: String, method: String = "GET", headers: Map<String, String> = emptyMap(), form: String? = null): Resp {
    val c = URL(url).openConnection() as HttpURLConnection
    try {
      c.connectTimeout = 10_000
      c.readTimeout = 20_000
      c.requestMethod = method
      c.instanceFollowRedirects = false
      for ((k, v) in headers) c.setRequestProperty(k, v)
      if (form != null) {
        c.doOutput = true
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
        c.outputStream.use { it.write(form.toByteArray()) }
      }
      val code = c.responseCode
      val body = (if (code >= 400) c.errorStream else c.inputStream)?.bufferedReader()?.use { it.readText() } ?: ""
      val cookies = c.headerFields.filterKeys { it != null && it.equals("Set-Cookie", ignoreCase = true) }.values.flatten()
      return Resp(code, body, cookies)
    } finally {
      c.disconnect()
    }
  }

  // ------------------------------------------------------------------ notifications

  private fun createChannels() {
    if (Build.VERSION.SDK_INT < 26) return
    val nm = getSystemService(NotificationManager::class.java)
    nm.createNotificationChannels(listOf(
      NotificationChannel(CH_DL, "Finished downloads", NotificationManager.IMPORTANCE_DEFAULT),
      NotificationChannel(CH_LIB, "New on Jellyfin", NotificationManager.IMPORTANCE_DEFAULT),
      NotificationChannel(CH_WATCH, "Background watcher", NotificationManager.IMPORTANCE_MIN).apply {
        description = "Shown while Remotarr watches for finished downloads and new episodes"
        setShowBadge(false)
      },
    ))
  }

  private fun openApp(view: String?): PendingIntent {
    val i = Intent(this, MainActivity::class.java)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    if (view != null) i.putExtra(EXTRA_VIEW, view)
    // A distinct request code per view, so the extras of one don't overwrite the other's.
    return PendingIntent.getActivity(this, view?.hashCode() ?: 0, i,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  private fun watchNotification() = NotificationCompat.Builder(this, CH_WATCH)
    .setSmallIcon(R.drawable.ic_stat_tv)
    .setContentTitle("Watching your media server")
    .setContentText("Alerts when downloads finish and new episodes reach Jellyfin")
    .setPriority(NotificationCompat.PRIORITY_MIN)
    .setSilent(true)
    .setOngoing(true)
    .setContentIntent(openApp(null))
    .build()

  private fun notify(id: Int, channel: String, icon: Int, title: String, text: String, view: String) {
    if (Build.VERSION.SDK_INT >= 33 &&
      checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return
    val n = NotificationCompat.Builder(this, channel)
      .setSmallIcon(icon)
      .setContentTitle(title)
      .setContentText(text)
      .setStyle(NotificationCompat.BigTextStyle().bigText(text))
      .setContentIntent(openApp(view))
      .setAutoCancel(true)
      .build()
    getSystemService(NotificationManager::class.java).notify(id, n)
  }
}

/** Restart the watcher after a reboot or an app update (both kill it). */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    if (intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      WatchService.sync(ctx)
    }
  }
}
