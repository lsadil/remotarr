//! All network calls live here, in Rust: Sonarr/Radarr (generic API proxy),
//! qBittorrent (add + list) and Jellyfin (scan). Doing HTTP from Rust avoids
//! CORS and Android's cleartext-HTTP rules for the web view.

use anyhow::{anyhow, bail, Context, Result};
use reqwest::{header, multipart, Client, Method, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Config {
    pub sonarr_url: String,
    pub sonarr_key: String,
    pub radarr_url: String,
    pub radarr_key: String,
    pub qbit_url: String,
    pub qbit_user: String,
    pub qbit_pass: String,
    pub jellyfin_url: String,
    pub jellyfin_key: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Torrent {
    pub hash: String,
    pub name: String,
    #[serde(default)]
    pub category: String,
    pub progress: f64,
    pub dlspeed: i64,
    pub eta: i64,
    pub size: i64,
    pub state: String,
}

fn base(url: &str) -> &str {
    url.trim_end_matches('/')
}

fn client() -> Result<Client> {
    // Interactive release searches hit every tracker and can take a while.
    Ok(Client::builder()
        .timeout(Duration::from_secs(150))
        .cookie_store(true)
        .build()?)
}

// ------------------------------------------------------------ Sonarr/Radarr

/// Pull a readable message out of an *arr error body.
fn arr_error(text: &str) -> String {
    if let Ok(v) = serde_json::from_str::<Value>(text) {
        if let Some(m) = v.get("message").and_then(Value::as_str) {
            return m.to_string();
        }
        if let Some(arr) = v.as_array() {
            let msgs: Vec<&str> = arr
                .iter()
                .filter_map(|e| e.get("errorMessage").and_then(Value::as_str))
                .collect();
            if !msgs.is_empty() {
                return msgs.join("; ");
            }
        }
    }
    text.chars().take(200).collect()
}

/// Generic call to Sonarr or Radarr's v3 API.
pub async fn arr(
    cfg: &Config,
    service: &str,
    method: &str,
    path: &str,
    query: Option<Vec<(String, String)>>,
    body: Option<Value>,
) -> Result<Value> {
    let (url, key, name) = match service {
        "sonarr" => (&cfg.sonarr_url, &cfg.sonarr_key, "Sonarr"),
        "radarr" => (&cfg.radarr_url, &cfg.radarr_key, "Radarr"),
        _ => bail!("unknown service {service}"),
    };
    if url.is_empty() || key.is_empty() {
        bail!("{name} is not set up in Settings");
    }
    if !path.starts_with("/api/v3/") {
        bail!("invalid path");
    }
    let method = Method::from_bytes(method.to_uppercase().as_bytes())?;
    let mut rb = client()?
        .request(method, format!("{}{}", base(url), path))
        .header("X-Api-Key", key);
    if let Some(q) = query {
        rb = rb.query(&q);
    }
    if let Some(b) = body {
        rb = rb.json(&b);
    }
    let res = rb
        .send()
        .await
        .with_context(|| format!("{name} unreachable"))?;
    let status = res.status();
    let text = res.text().await?;
    if status == StatusCode::UNAUTHORIZED {
        bail!("{name} rejected the API key");
    }
    if !status.is_success() {
        bail!("{name}: {}", arr_error(&text));
    }
    if text.trim().is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_str(&text).map_err(|e| anyhow!("{name}: bad response ({e})"))
}

// ------------------------------------------------------------- qBittorrent

async fn qbit_login(cfg: &Config) -> Result<Client> {
    if cfg.qbit_url.is_empty() {
        bail!("qBittorrent is not set up in Settings");
    }
    let c = client()?;
    let res = c
        .post(format!("{}/api/v2/auth/login", base(&cfg.qbit_url)))
        .header(header::REFERER, base(&cfg.qbit_url))
        .form(&[("username", &cfg.qbit_user), ("password", &cfg.qbit_pass)])
        .send()
        .await
        .context("qBittorrent unreachable")?;
    if res.status() == StatusCode::FORBIDDEN {
        bail!("qBittorrent banned this device after failed logins; restart qbittorrent");
    }
    let body = res.error_for_status()?.text().await?;
    if body.trim() == "Fails." {
        bail!("wrong qBittorrent username or password");
    }
    Ok(c)
}

/// Add a .torrent file or magnet link.
/// `category` ("tv"/"movies") lets Sonarr/Radarr import it;
/// `savepath` instead drops it straight into a library folder.
pub async fn qbit_add(
    cfg: &Config,
    torrent: Option<Vec<u8>>,
    magnet: Option<String>,
    category: Option<String>,
    savepath: Option<String>,
) -> Result<()> {
    let mut form = multipart::Form::new();
    match (torrent, magnet) {
        (Some(bytes), _) if !bytes.is_empty() => {
            if bytes.first() != Some(&b'd') {
                bail!("this file is not a valid .torrent");
            }
            form = form.part(
                "torrents",
                multipart::Part::bytes(bytes)
                    .file_name("upload.torrent")
                    .mime_str("application/x-bittorrent")?,
            );
        }
        (_, Some(m)) if m.trim().starts_with("magnet:") => form = form.text("urls", m.trim().to_string()),
        _ => bail!("choose a .torrent file or paste a magnet link"),
    }
    if let Some(c) = category.filter(|c| !c.is_empty()) {
        form = form.text("category", c);
    }
    if let Some(p) = savepath.filter(|p| !p.is_empty()) {
        form = form.text("savepath", p).text("autoTMM", "false");
    }
    let qb = qbit_login(cfg).await?;
    let body = qb
        .post(format!("{}/api/v2/torrents/add", base(&cfg.qbit_url)))
        .header(header::REFERER, base(&cfg.qbit_url))
        .multipart(form)
        .send()
        .await?
        .error_for_status()?
        .text()
        .await?;
    if body.trim() == "Fails." {
        bail!("qBittorrent refused it (already added?)");
    }
    Ok(())
}

pub async fn qbit_list(cfg: &Config) -> Result<Vec<Torrent>> {
    let qb = qbit_login(cfg).await?;
    Ok(qb
        .get(format!("{}/api/v2/torrents/info", base(&cfg.qbit_url)))
        .header(header::REFERER, base(&cfg.qbit_url))
        .query(&[("sort", "added_on"), ("reverse", "true"), ("limit", "30")])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?)
}

// ---------------------------------------------------------------- Jellyfin

async fn jellyfin(cfg: &Config, method: Method, path: &str) -> Result<reqwest::Response> {
    if cfg.jellyfin_url.is_empty() || cfg.jellyfin_key.is_empty() {
        bail!("Jellyfin is not set up in Settings");
    }
    let res = client()?
        .request(method, format!("{}{}", base(&cfg.jellyfin_url), path))
        .header(
            header::AUTHORIZATION,
            format!("MediaBrowser Token=\"{}\"", cfg.jellyfin_key),
        )
        .send()
        .await
        .context("Jellyfin unreachable")?;
    if res.status() == StatusCode::UNAUTHORIZED {
        bail!("Jellyfin rejected the API key");
    }
    Ok(res.error_for_status()?)
}

/// Ask Jellyfin to rescan all libraries.
pub async fn jellyfin_scan(cfg: &Config) -> Result<()> {
    jellyfin(cfg, Method::POST, "/Library/Refresh").await?;
    Ok(())
}

/// Returns the server name, to test the connection.
pub async fn jellyfin_ping(cfg: &Config) -> Result<String> {
    let v: Value = jellyfin(cfg, Method::GET, "/System/Info").await?.json().await?;
    Ok(v.get("ServerName")
        .and_then(Value::as_str)
        .unwrap_or("Jellyfin")
        .to_string())
}
