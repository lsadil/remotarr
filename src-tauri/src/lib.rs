mod api;

use api::Config;
use serde_json::Value;

fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

#[tauri::command]
async fn arr(
    cfg: Config,
    service: String,
    method: String,
    path: String,
    query: Option<Vec<(String, String)>>,
    body: Option<Value>,
) -> Result<Value, String> {
    api::arr(&cfg, &service, &method, &path, query, body)
        .await
        .map_err(err)
}

#[tauri::command]
async fn qbit_add(
    cfg: Config,
    torrent: Option<Vec<u8>>,
    magnet: Option<String>,
    category: Option<String>,
    savepath: Option<String>,
) -> Result<(), String> {
    api::qbit_add(&cfg, torrent, magnet, category, savepath)
        .await
        .map_err(err)
}

#[tauri::command]
async fn qbit(
    cfg: Config,
    method: String,
    path: String,
    params: Option<Vec<(String, String)>>,
) -> Result<Value, String> {
    api::qbit(&cfg, &method, &path, params.unwrap_or_default())
        .await
        .map_err(err)
}

#[tauri::command]
async fn jellyfin_scan(cfg: Config) -> Result<(), String> {
    api::jellyfin_scan(&cfg).await.map_err(err)
}

#[tauri::command]
async fn jellyfin_ping(cfg: Config) -> Result<String, String> {
    api::jellyfin_ping(&cfg).await.map_err(err)
}

#[tauri::command]
async fn sign_in(service: String, url: String, username: String, password: String, device: String) -> Result<api::SignedIn, String> {
    api::sign_in(&service, &url, &username, &password, &device).await.map_err(err)
}

#[tauri::command]
async fn discover() -> Result<Vec<api::Found>, String> {
    api::discover().await.map_err(err)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            arr,
            qbit,
            qbit_add,
            jellyfin_scan,
            jellyfin_ping,
            sign_in,
            discover
        ])
        .run(tauri::generate_context!())
        .expect("error while running the app");
}
