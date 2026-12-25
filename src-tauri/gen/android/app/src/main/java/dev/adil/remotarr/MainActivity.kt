package dev.adil.remotarr

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import org.json.JSONObject

class MainActivity : TauriActivity() {
  private var webView: WebView? = null
  /** Tab asked for by a tapped notification, until the web UI takes it. */
  @Volatile private var launchView: String? = null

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
    // Android 17+ blocks connections to the local network (where Sonarr, Radarr,
    // qBittorrent and Jellyfin live) unless the user grants ACCESS_LOCAL_NETWORK.
    // Android 13+ needs POST_NOTIFICATIONS for download/Jellyfin alerts.
    // One request for both: a second launch while a dialog is open would be dropped.
    val wanted = buildList {
      if (Build.VERSION.SDK_INT >= 37) add(LOCAL_NETWORK)
      if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
    }.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
    if (wanted.isNotEmpty()) askPermissions.launch(wanted.toTypedArray())
  }

  override fun onWebViewCreate(webView: WebView) {
    this.webView = webView
    webView.addJavascriptInterface(Bridge(), "RemotarrAndroid")
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    val view = intent.getStringExtra(WatchService.EXTRA_VIEW) ?: return
    webView?.evaluateJavascript("window.remotarrOpen && remotarrOpen(${JSONObject.quote(view)})", null)
  }

  /** `window.RemotarrAndroid` in the web UI. Methods run on a background (binder) thread. */
  inner class Bridge {
    /** Settings for the background watcher (JSON: qbit/jellyfin credentials + notify switches). */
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

    /** The tab a tapped notification asked for ("" if none); returned once. */
    @JavascriptInterface
    fun takeLaunchView(): String = (launchView ?: "").also { launchView = null }
  }

  private companion object {
    const val LOCAL_NETWORK = "android.permission.ACCESS_LOCAL_NETWORK"
  }
}
