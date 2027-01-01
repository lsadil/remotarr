# Remotarr

Control your home media server from your Android phone: Sonarr, Radarr, qBittorrent, Jellyfin and Bazarr in one app.

## Features

- **Library**: your shows and movies as a poster grid or list, with filters, sorting and search. Show and movie pages take their colors from the poster; toggle monitoring, search for missing episodes, pick a release from a specific tracker, delete files, start a Jellyfin scan.
- **Discover**: browse popular shows and movies or search shows and movies together, and add one, either letting Sonarr or Radarr pick the best release or choosing one yourself.
- **Activity**: the download queue with stuck imports, what airs or releases in the next three weeks and what is missing, show by show.
- **Server health**: the status of every service, Sonarr and Radarr warnings, and free disk space.
- **Subtitles**: with Bazarr, see which subtitles a movie or episode is missing and search for them.
- **Downloads**: posters and titles with live qBittorrent speeds and progress, pause or resume one or many, alternative speed limits, per-torrent files, priorities and trackers.
- **Add torrents**: from a `.torrent` file or magnet link, including links opened or shared from other apps. Remotarr previews the content, detects whether it is a show or a movie and sends it through Sonarr or Radarr, or straight to a folder.
- **Notifications**: when a download finishes and when new episodes or movies reach Jellyfin, even with the app closed.
- **Fits your phone**: Material You colors from your wallpaper, light and dark mode, an optional pure black theme, Android's text size and TalkBack.

Every service is optional: turn off the ones you do not use.

## Requirements

- Android 7.0 or later
- Any of: Sonarr v3 or v4, Radarr v3 or later, qBittorrent with the Web UI enabled, Jellyfin, Bazarr
- The phone must reach your server, on your home Wi-Fi or through a VPN such as Tailscale

## Install

Download the APK from the [latest release](https://github.com/lsadil/remotarr/releases/latest) and open it on your phone. New versions install over the old one and keep your settings.

## First launch

Remotarr searches your network for the services, asks you to sign in to each one or enter its API key, and tests the connections. When you sign in, Remotarr fetches the key and does not keep the password; qBittorrent has no key, so its login is stored. You can also skip it and fill in everything under Settings → Servers.

## Privacy

Your addresses, keys and passwords are stored only on your phone. Remotarr talks to your own servers and loads posters from TMDB and TheTVDB through the links Sonarr and Radarr provide. There are no accounts, ads or analytics.

Remotarr is not affiliated with Sonarr, Radarr, qBittorrent, Jellyfin, Bazarr, TMDB or TheTVDB.

## Building from source

You need [Rust](https://rustup.rs) with the Android target (`rustup target add aarch64-linux-android`), the Tauri CLI (`cargo install tauri-cli --version "^2" --locked`), JDK 17 and the Android SDK and NDK, with `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` set. On Windows, Rust also needs the Visual Studio C++ build tools.

```sh
cd src-tauri
cargo tauri android build --debug --apk --target aarch64
```

The APK is written to `src-tauri/gen/android/app/build/outputs/apk/`. A debug build is signed differently from the releases, so uninstall the release app before installing it. To try the interface on a computer, run `cargo tauri dev`.

## License

Remotarr is free software under the [GNU General Public License v3.0 or later](LICENSE).
