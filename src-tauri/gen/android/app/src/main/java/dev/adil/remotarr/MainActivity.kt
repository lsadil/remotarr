package dev.adil.remotarr

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.IntentCompat
import org.json.JSONObject
import kotlin.math.roundToInt

class MainActivity : TauriActivity() {
  private var webView: WebView? = null
  @Volatile private var launchView: String? = null
  @Volatile private var shared: String? = null

  private val askPermissions =
    registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
      if (result[LOCAL_NETWORK] == false) {
        Toast.makeText(
          this,
          "Without local network access Remotarr can't reach your server. Enable it in Settings > Apps > Remotarr > Permissions.",
          Toast.LENGTH_LONG
        ).show()
      }
    }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    launchView = intent?.getStringExtra(WatchService.EXTRA_VIEW)
    shared = sharedTorrent(intent)
    // Android 17 drops LAN connections without ACCESS_LOCAL_NETWORK; one request for both
    // permissions because a second launch while a dialog is open is dropped
    val wanted = buildList {
      if (Build.VERSION.SDK_INT >= 37) add(LOCAL_NETWORK)
      if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
    }.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
    if (wanted.isNotEmpty()) askPermissions.launch(wanted.toTypedArray())
  }

  // uiMode is in configChanges, so nothing else recolors the status bar icons when dark mode switches
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    enableEdgeToEdge()
  }

  override fun onWebViewCreate(webView: WebView) {
    this.webView = webView
    webView.settings.textZoom = (resources.configuration.fontScale * 100).roundToInt()
    webView.addJavascriptInterface(Bridge(), "RemotarrAndroid")
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    sharedTorrent(intent)?.let {
      shared = it
      webView?.evaluateJavascript("window.remotarrShared && remotarrShared()", null)
      return
    }
    val view = intent.getStringExtra(WatchService.EXTRA_VIEW) ?: return
    webView?.evaluateJavascript("window.remotarrOpen && remotarrOpen(${JSONObject.quote(view)})", null)
  }

  private fun sharedTorrent(intent: Intent?): String? {
    when (intent?.action) {
      Intent.ACTION_VIEW -> {
        val uri = intent.data ?: return null
        return if (uri.scheme.equals("magnet", ignoreCase = true)) JSONObject().put("magnet", uri.toString()).toString() else torrentFile(uri)
      }
      Intent.ACTION_SEND -> {
        val magnet = intent.getStringExtra(Intent.EXTRA_TEXT)?.let { Regex("""magnet:\?\S+""").find(it)?.value }
        if (magnet != null) return JSONObject().put("magnet", magnet).toString()
        return IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)?.let(::torrentFile)
      }
    }
    return null
  }

  private fun torrentFile(uri: Uri): String? = try {
    val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() }
    if (bytes == null || bytes.size > 10 shl 20) null
    else {
      val name = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
        ?.use { c -> if (c.moveToFirst()) c.getString(0) else null } ?: uri.lastPathSegment ?: "shared.torrent"
      JSONObject().put("name", name).put("data", Base64.encodeToString(bytes, Base64.NO_WRAP)).toString()
    }
  } catch (e: Exception) {
    null
  }

  // methods run on a binder thread, not the UI thread
  inner class Bridge {
    @JavascriptInterface
    fun configure(json: String) = WatchService.configure(applicationContext, json)

    @JavascriptInterface
    fun notificationsAllowed(): Boolean = Build.VERSION.SDK_INT < 33 ||
      checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    @JavascriptInterface
    fun openNotificationSettings() {
      startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
        .putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
    }

    @JavascriptInterface
    fun takeShared(): String = (shared ?: "").also { shared = null }

    @JavascriptInterface
    fun takeLaunchView(): String = (launchView ?: "").also { launchView = null }

    @JavascriptInterface
    fun fontScale(): Float = resources.configuration.fontScale

    @JavascriptInterface
    fun openUrl(url: String) = startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))

    @JavascriptInterface
    fun accentColor(): String =
      if (Build.VERSION.SDK_INT >= 31) "#%06X".format(getColor(android.R.color.system_accent1_500) and 0xFFFFFF) else ""
  }

  private companion object {
    const val LOCAL_NETWORK = "android.permission.ACCESS_LOCAL_NETWORK"
  }
}
