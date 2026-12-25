//! All network calls live here, in Rust: Sonarr/Radarr (generic API proxy),
//! qBittorrent (add + list), Jellyfin (scan) and finding those servers on the
//! local network. Doing HTTP from Rust avoids
//! CORS and Android's cleartext-HTTP rules for the web view.

use anyhow::{anyhow, bail, Context, Result};
use reqwest::{header, multipart, Client, Method, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tokio::net::TcpStream;
use tokio::sync::Semaphore;
use tokio::task::JoinSet;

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

/// One client for Sonarr, Radarr and Jellyfin, so connections are pooled and
/// reused instead of set up again for every request (they authenticate with an
/// API key header, so no cookies to keep apart).
fn client() -> Client {
    static CLIENT: OnceLock<Client> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            Client::builder()
                // Interactive release searches hit every tracker and can take a while.
                .timeout(Duration::from_secs(150))
                .build()
                .expect("HTTP client")
        })
        .clone()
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
    let mut rb = client()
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

/// One logged-in qBittorrent session, reused across calls (logging in on every
/// poll was slow and risked a ban). Keyed by url|user|pass so a settings change
/// starts a new session.
static QB: Mutex<Option<(String, Client)>> = Mutex::new(None);

async fn qbit_login(cfg: &Config) -> Result<Client> {
    if cfg.qbit_url.is_empty() {
        bail!("qBittorrent is not set up in Settings");
    }
    let c = Client::builder()
        .timeout(Duration::from_secs(30))
        .cookie_store(true)
        .build()?;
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

async fn qbit_client(cfg: &Config, fresh: bool) -> Result<Client> {
    let key = format!("{}|{}|{}", cfg.qbit_url, cfg.qbit_user, cfg.qbit_pass);
    if !fresh {
        if let Some((k, c)) = QB.lock().unwrap().as_ref() {
            if *k == key {
                return Ok(c.clone());
            }
        }
    }
    let c = qbit_login(cfg).await?;
    *QB.lock().unwrap() = Some((key, c.clone()));
    Ok(c)
}

/// Send a request with the shared session; log in again once if it expired.
async fn qbit_send<F>(cfg: &Config, build: F) -> Result<reqwest::Response>
where
    F: Fn(&Client) -> Result<reqwest::RequestBuilder>,
{
    for attempt in 0..2 {
        let c = qbit_client(cfg, attempt == 1).await?;
        let res = build(&c)?
            .header(header::REFERER, base(&cfg.qbit_url))
            .send()
            .await
            .context("qBittorrent unreachable")?;
        if res.status() == StatusCode::FORBIDDEN && attempt == 0 {
            continue; // session expired: log in again
        }
        if res.status() == StatusCode::NOT_FOUND {
            bail!("qBittorrent: not found (404)");
        }
        return Ok(res.error_for_status()?);
    }
    unreachable!()
}

/// Generic qBittorrent Web API call. GET sends `params` as query, POST as form.
/// Returns JSON when the body is JSON, otherwise the text.
pub async fn qbit(
    cfg: &Config,
    method: &str,
    path: &str,
    params: Vec<(String, String)>,
) -> Result<Value> {
    if !path.starts_with("/api/v2/") || path.starts_with("/api/v2/auth") {
        bail!("invalid path");
    }
    let url = format!("{}{}", base(&cfg.qbit_url), path);
    let post = method.eq_ignore_ascii_case("post");
    let res = qbit_send(cfg, |c| {
        Ok(if post { c.post(&url).form(&params) } else { c.get(&url).query(&params) })
    })
    .await?;
    let text = res.text().await?;
    Ok(serde_json::from_str(&text).unwrap_or(Value::String(text)))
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
    let torrent = torrent.filter(|b| !b.is_empty());
    let magnet = magnet.map(|m| m.trim().to_string()).filter(|m| m.starts_with("magnet:"));
    if torrent.is_none() && magnet.is_none() {
        bail!("choose a .torrent file or paste a magnet link");
    }
    if let Some(b) = &torrent {
        if b.first() != Some(&b'd') {
            bail!("this file is not a valid .torrent");
        }
    }
    let category = category.filter(|c| !c.is_empty());
    let savepath = savepath.filter(|p| !p.is_empty());
    let url = format!("{}/api/v2/torrents/add", base(&cfg.qbit_url));
    // multipart forms can't be cloned, so rebuild it for a possible retry
    let body = qbit_send(cfg, |c| {
        let mut form = multipart::Form::new();
        if let Some(b) = &torrent {
            form = form.part(
                "torrents",
                multipart::Part::bytes(b.clone())
                    .file_name("upload.torrent")
                    .mime_str("application/x-bittorrent")?,
            );
        } else if let Some(m) = &magnet {
            form = form.text("urls", m.clone());
        }
        if let Some(cat) = &category {
            form = form.text("category", cat.clone());
        }
        if let Some(p) = &savepath {
            form = form.text("savepath", p.clone()).text("autoTMM", "false");
        }
        Ok(c.post(&url).multipart(form))
    })
    .await?
    .text()
    .await?;
    if body.trim() == "Fails." {
        bail!("qBittorrent refused it (already added?)");
    }
    Ok(())
}

pub async fn qbit_list(cfg: &Config) -> Result<Vec<Torrent>> {
    let v = qbit(
        cfg,
        "get",
        "/api/v2/torrents/info",
        vec![("sort".into(), "added_on".into()), ("reverse".into(), "true".into())],
    )
    .await?;
    Ok(serde_json::from_value(v)?)
}

// ---------------------------------------------------------------- Jellyfin

async fn jellyfin(cfg: &Config, method: Method, path: &str) -> Result<reqwest::Response> {
    if cfg.jellyfin_url.is_empty() || cfg.jellyfin_key.is_empty() {
        bail!("Jellyfin is not set up in Settings");
    }
    let res = client()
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

// --------------------------------------------------------------- discovery

/// A server found on the local network.
#[derive(Debug, Serialize)]
pub struct Found {
    /// "sonarr" | "radarr" | "qbit" | "jellyfin"
    pub service: &'static str,
    pub url: String,
    /// What to show, e.g. "Jellyfin 10.10.3 · DESKTOP".
    pub name: String,
}

/// The services' default ports (8090: a common qBittorrent alternative).
const SCAN_PORTS: [u16; 5] = [8989, 7878, 8080, 8090, 8096];

/// This device's private IPv4 addresses (home LAN), found by asking the OS which
/// local address it would use to reach a few destinations. No packet is sent.
fn local_ipv4s() -> Vec<Ipv4Addr> {
    let mut out = Vec::new();
    for dest in ["1.1.1.1:53", "192.168.1.1:9", "10.0.0.1:9", "172.16.0.1:9"] {
        let Ok(s) = std::net::UdpSocket::bind("0.0.0.0:0") else { continue };
        if s.connect(dest).is_err() {
            continue;
        }
        if let Ok(SocketAddr::V4(a)) = s.local_addr() {
            let ip = *a.ip();
            if ip.is_private() && !out.contains(&ip) {
                out.push(ip);
            }
        }
    }
    out
}

/// Jellyfin answers "who is JellyfinServer?" on UDP 7359, which also finds it on a
/// non-default port. Its reply's address can be wrong (e.g. 127.0.0.1), so only the
/// port is taken from it, with the sender's IP.
async fn jellyfin_broadcast() -> Vec<String> {
    let mut urls = Vec::new();
    let Ok(sock) = tokio::net::UdpSocket::bind("0.0.0.0:0").await else { return urls };
    if sock.set_broadcast(true).is_err()
        || sock.send_to(b"who is JellyfinServer?", "255.255.255.255:7359").await.is_err()
    {
        return urls;
    }
    let mut buf = [0u8; 2048];
    let deadline = tokio::time::Instant::now() + Duration::from_millis(1500);
    while let Ok(Ok((n, from))) = tokio::time::timeout_at(deadline, sock.recv_from(&mut buf)).await {
        if let std::net::IpAddr::V4(ip) = from.ip() {
            if ip.is_link_local() {
                continue; // same server seen through a link-local interface
            }
        }
        let port = serde_json::from_slice::<Value>(&buf[..n])
            .ok()
            .and_then(|v| v.get("Address")?.as_str().and_then(|a| reqwest::Url::parse(a).ok()))
            .and_then(|u| u.port_or_known_default())
            .unwrap_or(8096);
        urls.push(format!("http://{}:{port}", from.ip()));
    }
    urls
}

/// Tell which service answers at `base` from its web page title.
async fn identify(client: &Client, base: String) -> Option<Found> {
    let page = client.get(format!("{base}/")).send().await.ok()?.text().await.ok()?;
    let title = page
        .split_once("<title>")
        .and_then(|(_, rest)| rest.split_once("</title>"))
        .map_or(page.as_str(), |(t, _)| t)
        .to_lowercase();
    let (service, label) = if title.contains("sonarr") {
        ("sonarr", "Sonarr")
    } else if title.contains("radarr") {
        ("radarr", "Radarr")
    } else if title.contains("qbittorrent") {
        ("qbit", "qBittorrent")
    } else if title.contains("jellyfin") {
        ("jellyfin", "Jellyfin")
    } else {
        return None;
    };
    let mut name = label.to_string();
    if service == "jellyfin" {
        if let Ok(res) = client.get(format!("{base}/System/Info/Public")).send().await {
            if let Ok(v) = res.json::<Value>().await {
                let s = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or("").to_string();
                name = format!("Jellyfin {} · {}", s("Version"), s("ServerName"));
            }
        }
    }
    Some(Found { service, url: base, name })
}

/// Find Sonarr, Radarr, qBittorrent and Jellyfin on the local network: try their
/// default ports on every address of this device's /24, plus Jellyfin's broadcast
/// discovery, then identify whatever answers. Takes a few seconds.
pub async fn discover() -> Result<Vec<Found>> {
    let ips = local_ipv4s();
    if ips.is_empty() {
        bail!("not connected to a local network (Wi-Fi)");
    }
    let scan = async {
        let permits = Arc::new(Semaphore::new(160));
        let mut tasks = JoinSet::new();
        for ip in ips.iter().take(2) {
            let [a, b, c, _] = ip.octets();
            for host in 1..=254u8 {
                for port in SCAN_PORTS {
                    let permits = permits.clone();
                    let addr = SocketAddrV4::new(Ipv4Addr::new(a, b, c, host), port);
                    tasks.spawn(async move {
                        let _permit = permits.acquire_owned().await.ok()?;
                        let conn = tokio::time::timeout(Duration::from_millis(700), TcpStream::connect(addr));
                        conn.await.ok()?.ok()?;
                        Some(format!("http://{addr}"))
                    });
                }
            }
        }
        let mut open = Vec::new();
        while let Some(r) = tasks.join_next().await {
            if let Ok(Some(url)) = r {
                open.push(url);
            }
        }
        open
    };
    let (mut urls, jf) = tokio::join!(scan, jellyfin_broadcast());
    urls.extend(jf);
    urls.sort();
    urls.dedup();

    let client = Client::builder().timeout(Duration::from_secs(4)).build()?;
    let mut tasks = JoinSet::new();
    for url in urls {
        let client = client.clone();
        tasks.spawn(async move { identify(&client, url).await });
    }
    let mut found = Vec::new();
    while let Some(r) = tasks.join_next().await {
        if let Ok(Some(f)) = r {
            found.push(f);
        }
    }
    found.sort_by(|a, b| (a.service, &a.url).cmp(&(b.service, &b.url)));
    Ok(found)
}
