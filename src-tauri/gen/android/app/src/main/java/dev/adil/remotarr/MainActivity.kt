package dev.adil.remotarr

import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts

class MainActivity : TauriActivity() {
  // Android 17+ blocks connections to the local network (where Sonarr, Radarr,
  // qBittorrent and Jellyfin live) unless the user grants this permission.
  private val askLocalNetwork =
    registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
      if (!granted) {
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
    if (Build.VERSION.SDK_INT >= 37 &&
      checkSelfPermission(LOCAL_NETWORK) != PackageManager.PERMISSION_GRANTED
    ) {
      askLocalNetwork.launch(LOCAL_NETWORK)
    }
  }

  private companion object {
    const val LOCAL_NETWORK = "android.permission.ACCESS_LOCAL_NETWORK"
  }
}
