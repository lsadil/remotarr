# Remotarr

Android app to control Sonarr, Radarr, qBittorrent and Jellyfin from your phone. Built with Tauri 2 and Rust.

- **Library**: browse your shows and movies, toggle monitoring, search and pick releases, delete files.
- **Discover**: search and add new shows or movies, automatically or by picking a release from a specific tracker.
- **Upload**: send a `.torrent` file or magnet link to qBittorrent, through Sonarr/Radarr or directly into a Jellyfin folder.

## Requirements

- [Rust](https://rustup.rs) and the Android target: `rustup target add aarch64-linux-android`
- Tauri CLI: `cargo install tauri-cli --version "^2" --locked`
- JDK 17
- Android SDK and NDK
- Environment variables `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` pointing to the above

On Windows, Rust also needs the Visual Studio C++ build tools.

## Build

```sh
cd src-tauri
cargo tauri android build --debug --apk --target aarch64
```

The APK is written to `src-tauri/gen/android/app/build/outputs/apk/`. Copy it to your phone and install it.

To try the app on your computer first: `cargo tauri dev`.

## Setup

On first launch the app opens Settings:

1. Enter your server address and tap **Fill** to set the four service URLs.
2. Add the API keys (Sonarr/Radarr: Settings > General; Jellyfin: Dashboard > API Keys) and your qBittorrent login.
3. Tap **Test connections**, then **Save**.

Your phone must be able to reach the server on the ports of each service (by default 8989, 7878, 8080, 8096). To use it away from home, use a VPN such as Tailscale.

Settings are stored on the phone only.

## Releases

Pushing a `vX.Y.Z` tag on the `release` branch builds the signed APK, publishes the GitHub release and merges the tag into `main`. It needs these repository secrets (Settings > Secrets and variables > Actions):

| Secret | Value |
|---|---|
| `KEYSTORE_BASE64` | base64 of the signing keystore |
| `KEYSTORE_PASSWORD` | keystore and key password |
| `KEY_ALIAS` | key alias |
| `RELEASE_TOKEN` | optional: a token with contents and workflows write access, needed to merge a release that changes `.github/workflows` (`GITHUB_TOKEN` may not push workflow changes) |
