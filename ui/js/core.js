export const invoke = window.__TAURI__.core.invoke;
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const P = {
  search: "M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z",
  settings: "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z",
  back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  check: "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  add: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  del: "M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
  refresh: "M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z",
  sync: "M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z",
  download: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
  upload: "M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z",
  library: "M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8 12.5v-9l6 4.5-6 4.5z",
  explore: "M12 10.9c-.61 0-1.1.49-1.1 1.1s.49 1.1 1.1 1.1c.61 0 1.1-.49 1.1-1.1s-.49-1.1-1.1-1.1zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19z",
  bookmark: "M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z",
  bookmarkOff: "M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15-5-2.18L7 18V5h10v13z",
  expand: "M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z",
  list: "M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z",
  movie: "M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z",
  pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
  play: "M8 5v14l11-7z",
  speed: "M20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44zm-9.79 6.84a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z",
  libraryLine: "M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H8V4h12v12zM12 5.5v9l6-4.5z",
  exploreLine: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-5.5-2.5 7.51-3.49L17.5 6.5 9.99 9.99 6.5 17.5zm5.5-6.6c.61 0 1.1.49 1.1 1.1s-.49 1.1-1.1 1.1-1.1-.49-1.1-1.1.49-1.1 1.1-1.1z",
  eventLine: "M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zm-7 5h5v5h-5z",
  downloadLine: "M19 9h-4V3H9v6H5l7 7 7-7zm-8 2V5h2v6h1.17L12 13.17 9.83 11H11zm-6 7h14v2H5z",
  settingsLine: "M19.43 12.98c.04-.32.07-.64.07-.98 0-.34-.03-.66-.07-.98l2.11-1.65c.19-.15.24-.42.12-.64l-2-3.46a.5.5 0 0 0-.61-.22l-2.49 1c-.52-.4-1.08-.73-1.69-.98l-.38-2.65A.488.488 0 0 0 14 2h-4c-.25 0-.46.18-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1a.566.566 0 0 0-.18-.03c-.17 0-.34.09-.43.25l-2 3.46c-.13.22-.07.49.12.64l2.11 1.65c-.04.32-.07.65-.07.98 0 .33.03.66.07.98l-2.11 1.65c-.19.15-.24.42-.12.64l2 3.46a.5.5 0 0 0 .61.22l2.49-1c.52.4 1.08.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.59 1.69-.98l2.49 1c.06.02.12.03.18.03.17 0 .34-.09.43-.25l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.65zm-1.98-1.71c.04.31.05.52.05.73 0 .21-.02.43-.05.73l-.14 1.13.89.7 1.08.84-.7 1.21-1.27-.51-1.04-.42-.9.68c-.43.32-.84.56-1.25.73l-1.06.43-.16 1.13-.2 1.35h-1.4l-.19-1.35-.16-1.13-1.06-.43c-.43-.18-.83-.41-1.23-.71l-.91-.7-1.06.43-1.27.51-.7-1.21 1.08-.84.89-.7-.14-1.13c-.03-.31-.05-.54-.05-.74s.02-.43.05-.73l.14-1.13-.89-.7-1.08-.84.7-1.21 1.27.51 1.04.42.9-.68c.43-.32.84-.56 1.25-.73l1.06-.43.16-1.13.2-1.35h1.39l.19 1.35.16 1.13 1.06.43c.43.18.83.41 1.23.71l.91.7 1.06-.43 1.27-.51.7 1.21-1.07.85-.89.7.14 1.13zM12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm0 6c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z",
  event: "M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z",
  tune: "M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z",
  arrowUp: "M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z",
  arrowDown: "M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z",
  tv: "M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z",
  close: "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
  checklist: "M22 7h-9v2h9V7zm0 8h-9v2h9v-2zM5.54 11 2 7.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 11zm0 8L2 15.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 19z",
  selectAll: "M3 5h2V3c-1.1 0-2 .9-2 2zm0 8h2v-2H3v2zm4 8h2v-2H7v2zM3 9h2V7H3v2zm10-6h-2v2h2V3zm6 0v2h2c0-1.1-.9-2-2-2zM5 21v-2H3c0 1.1.9 2 2 2zm-2-4h2v-2H3v2zM9 3H7v2h2V3zm2 18h2v-2h-2v2zm8-8h2v-2h-2v2zm0 8c1.1 0 2-.9 2-2h-2v2zm0-12h2V7h-2v2zm0 8h2v-2h-2v2zm-4 4h2v-2h-2v2zm0-16h2V3h-2v2zM7 17h10V7H7v10zm2-8h6v6H9V9z",
  dns: "M19 15v4H5v-4h14m1-2H4c-.55 0-1 .45-1 1v6c0 .55.45 1 1 1h16c.55 0 1-.45 1-1v-6c0-.55-.45-1-1-1zM7 18.5c-.82 0-1.5-.67-1.5-1.5s.68-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM19 5v4H5V5h14m1-2H4c-.55 0-1 .45-1 1v6c0 .55.45 1 1 1h16c.55 0 1-.45 1-1V4c0-.55-.45-1-1-1zM7 8.5c-.82 0-1.5-.67-1.5-1.5S6.18 5.5 7 5.5s1.5.68 1.5 1.5S7.83 8.5 7 8.5z",
  folder: "m9.17 6 2 2H20v10H4V6h5.17M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z",
  bell: "M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6z",
  palette: "M12 22C6.49 22 2 17.51 2 12S6.49 2 12 2s10 4.04 10 9c0 3.31-2.69 6-6 6h-1.77c-.28 0-.5.22-.5.5 0 .12.05.23.13.33.41.47.64 1.06.64 1.67A2.5 2.5 0 0 1 12 22zm0-18c-4.41 0-8 3.59-8 8s3.59 8 8 8c.28 0 .5-.22.5-.5a.54.54 0 0 0-.14-.35c-.41-.46-.63-1.05-.63-1.65a2.5 2.5 0 0 1 2.5-2.5H16c2.21 0 4-1.79 4-4 0-3.86-3.59-7-8-7z",
  info: "M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z",
  next: "M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6-6-6z",
  openNew: "M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z",
};
export const icon = (name, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24"><path d="${P[name]}"/></svg>`;
export const slotIcon = (name, slot = "icon") => `<svg class="i" slot="${slot}" viewBox="0 0 24 24"><path d="${P[name]}"/></svg>`;
export function hydrateIcons(root = document) {
  $$("svg[data-icon]", root).forEach((s) => { s.setAttribute("viewBox", "0 0 24 24"); s.innerHTML = `<path d="${P[s.dataset.icon]}"/>`; });
}

function nameButtons(root) {
  for (const b of root.querySelectorAll("mdui-button-icon[aria-label]")) {
    const sr = b.querySelector(":scope > .sr") || b.appendChild(Object.assign(document.createElement("span"), { className: "sr" }));
    if (sr.textContent !== b.getAttribute("aria-label")) sr.textContent = b.getAttribute("aria-label");
  }
}
// mdui doesn't forward aria-label to its inner button; slotted text names it
new MutationObserver(() => nameButtons(document.body)).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-label"] });
nameButtons(document.body);

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
export function size(b) {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0;
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
  return `${b.toFixed(i >= 3 ? 1 : 0)} ${u[i]}`;
}
const art = (item, type) => (item.images || []).find((i) => i.coverType === type)?.remoteUrl || "";
export const poster = (item) => art(item, "poster") || item.remotePoster || "";
export const backdrop = (item) => {
  const src = art(item, "fanart").replace(TMDB, "/t/p/w1280/").replace(/["'()\\\s]/g, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"));
  return src ? `<div class="backdrop" style="background-image:url('${src}')"></div>` : "";
};
export const CUSTOM_COLORS = [{ name: "ok", value: "#4CAF50" }];
export async function tintFrom(el, src) {
  if (!src || el._tint === src) return;
  el._tint = src;
  // TMDB omits Vary: Origin, so a poster already shown is cached without CORS headers
  const img = Object.assign(new Image(), { crossOrigin: "anonymous", src: thumb(src, "w92") });
  try {
    await img.decode();
    const hex = await mdui.getColorFromImage(img);
    if (el.isConnected) mdui.setColorScheme(hex, { target: el, customColors: CUSTOM_COLORS });
  } catch {}
}
const TMDB = /\/t\/p\/[^/]+\//;
const thumb = (src, tmdbSize) => TMDB.test(src) ? src.replace(TMDB, `/t/p/${tmdbSize}/`)
  : src.includes("artworks.thetvdb.com/") ? src.replace(/\.(jpg|png|webp)$/, "_t.$1") : src;
export const posterImg = (item, cls = "poster") => {
  const src = poster(item), small = thumb(src, "w342");
  return src ? `<img class="${cls}" loading="lazy" decoding="async" src="${esc(small)}" data-full="${esc(src)}" onerror="this.src!==this.dataset.full?this.src=this.dataset.full:this.style.visibility='hidden'">` : `<div class="${cls}"></div>`;
};
export const fmtDate = (d) => d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "TBA";
export const ageText = (hours) => hours < 24 ? `${Math.round(hours)} h` : `${Math.round(hours / 24)} d`;
export const dots = (...parts) => parts.filter(Boolean).join(" · ");
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const isFuture = (d) => d && new Date(d) > new Date();

export function snack(text, error = false, action = null) {
  mdui.snackbar({ message: text, closeable: error, autoCloseDelay: error || action ? 6000 : 3000, messageLine: 2, ...(action && { action: action.label, onActionClick: action.run }) });
}
export const fail = (e) => snack(String(e).replace(/^Error: /, ""), true);
// reqwest errors carry the URL and every nested cause; keep who failed and the last reason
export const briefError = (e) => String(e).replace(/: error sending request.*?(: ([^:(]+) \(os error \d+\))?$/s, (_, __, why) => (why ? `: ${why.toLowerCase()}` : ""));
export const spinner = () => `<div class="spinner"><mdui-circular-progress></mdui-circular-progress></div>`;
export const empty = (ic, text) => `<div class="empty">${icon(ic)}<div>${text}</div></div>`;

const SETUP_ERROR = /not set up|api key|username or password|refused|timed out|error sending request|dns/i;
export function showError(el, ic, err, retry, { settings = true } = {}) {
  const msg = String(err?.reason ?? err);
  const fix = settings && SETUP_ERROR.test(msg);
  el.innerHTML = `<div class="empty">${icon(ic)}<div>${esc(msg)}</div><div class="btn-row err-actions">
    <mdui-button variant="tonal" data-retry>Try again</mdui-button>${fix ? `<mdui-button variant="text" data-fix>Open settings</mdui-button>` : ""}</div></div>`;
  el._html = null;
  el.querySelector("[data-retry]").onclick = retry;
  el.querySelector("[data-fix]")?.addEventListener("click", () => window.openSettings());
}

export function segmented(el, onChange) {
  el.addEventListener("change", () => { if (el.value) onChange(el.value); });
}

export const setSeg = (el, v) => { el.value = v; };
export function pullToRefresh(target, scrollTop, refresh) {
  const ind = document.createElement("div");
  ind.className = "ptr"; ind.innerHTML = icon("refresh");
  target.appendChild(ind);
  let startY = null, startX = 0, pull = 0, busy = false;
  const show = (d) => { ind.style.opacity = Math.min(d / 80, 1); ind.style.transform = `translate(-50%, ${Math.min(d, 160) / 2}px) rotate(${d * 2}deg)`; };
  const reset = () => { ind.style.opacity = 0; ind.style.transform = "translate(-50%, 0)"; };
  target.addEventListener("touchstart", (e) => { startY = !busy && scrollTop() <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null; startX = e.touches[0].clientX; pull = 0; }, { passive: true });
  target.addEventListener("touchmove", (e) => {
    if (startY == null) return;
    pull = Math.max(0, e.touches[0].clientY - startY);
    if (scrollTop() > 0 || Math.abs(e.touches[0].clientX - startX) > pull) { startY = null; return reset(); }
    show(pull);
  }, { passive: true });
  target.addEventListener("touchend", async () => {
    if (startY == null) return;
    startY = null;
    if (pull < 80) return reset();
    busy = true; ind.classList.add("spin");
    try { await Promise.all([refresh(), new Promise((r) => setTimeout(r, 600))]); }
    finally { busy = false; ind.classList.remove("spin"); reset(); }
  });
}


export const load = (key, fallback) => { try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; } };
export const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
export const forget = (key) => { try { localStorage.removeItem(key); } catch {} };
export const epCode = (season, episode) => `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;

export const fold = (title, sub, body, { id = "", open = false, extra = "", lead = "" } = {}) => `<div class="fold ${open ? "open" : ""}" ${id ? `data-fold="${id}"` : ""}>
  <div class="fold-head">${lead}<div class="grow"><div class="title-s">${title}</div><div class="body-s ellipsis" data-sum>${sub}</div></div>
    ${extra}<span class="chev">${icon("expand")}</span></div>
  <div class="fold-body">${body}</div></div>`;
document.addEventListener("click", (e) => {
  const head = e.target.closest(".fold-head");
  if (head && !e.target.closest("mdui-switch")) head.parentElement.classList.toggle("open");
});

export function renderTabs(el, items, value) {
  el.innerHTML = items.map(([v, label]) => `<mdui-tab value="${v}">${esc(label)}</mdui-tab>`).join("");
  el.toggleAttribute("full-width", items.length <= 4);
  el.value = value;
  el.hidden = items.length < 2;
}
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
export function animateIn(el, dir = 0) {
  el.getAnimations().forEach((a) => a.cancel());
  if (reducedMotion.matches) return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
  const from = dir ? { opacity: 0.35, transform: `translateX(${dir * 24}px)` } : { opacity: 0, transform: "scale(.98)" };
  return el.animate([from, { opacity: 1, transform: "none" }], { duration: dir ? 250 : 200, easing: "cubic-bezier(.2, 0, 0, 1)" });
}
export function paint(el, html) {
  if (el._html === html) return;
  el.innerHTML = html;
  el._html = html;
}
export function loading(el) {
  if (!el.childElementCount || el.querySelector(".err-actions")) paint(el, spinner());
}
// Each page keeps its own place in the window's scroll, unless windowScroll is false
export function pager(tabs, list, onChange, { windowScroll = true } = {}) {
  list.classList.add("pager");
  let current = tabs.value, moving = false;
  const tops = {};
  const fit = () => {
    const active = windowScroll && [...list.children].find((c) => c.dataset.pane === current);
    if (!active || !list.clientWidth) return;
    for (const p of list.children) p.style.transform = p === active || !moving ? "" : `translateY(${scrollY - (tops[p.dataset.pane] || 0)}px)`;
    const room = moving ? innerHeight - list.getBoundingClientRect().top : 0;
    list.style.height = `${Math.max(active.offsetHeight, room)}px`;
  };
  const resized = new ResizeObserver(fit);
  const values = () => $$("mdui-tab", tabs).filter((t) => !t.hidden).map((t) => t.value);
  const page = (key) => {
    let p = [...list.children].find((c) => c.dataset.pane === key);
    if (!p) {
      p = document.createElement("div");
      p.dataset.pane = key;
      list.append(p);
      resized.observe(p);
    }
    return p;
  };
  const scrollTo = (v, behavior) => list.scrollTo({ left: values().indexOf(v) * list.clientWidth, behavior });
  const select = (v) => {
    if (!v || v === current) return;
    tops[current] = scrollY;
    current = v;
    tabs.value = v;
    if (windowScroll) {
      fit();
      window.scrollTo(0, tops[v] || 0);
      fit();
    }
    onChange(v);
  };
  const under = () => values()[Math.round(list.scrollLeft / list.clientWidth)];
  let tapped = false;
  list.addEventListener("scroll", () => {
    if (list.scrollTop) list.scrollTop = 0; // focusing something in a taller page can move it
    moving = true;
    fit();
    if (!tapped && under() && tabs.value !== under()) tabs.value = under();
  }, { passive: true });
  list.addEventListener("scrollend", () => { tapped = moving = false; select(under()); fit(); });
  let width = 0;
  new ResizeObserver(() => {
    if (list.clientWidth === width) return;
    width = list.clientWidth;
    scrollTo(current, "instant");
    fit();
  }).observe(list);
  tabs.addEventListener("change", () => {
    const v = tabs.value;
    if (v === under()) return select(v);
    tapped = moving = true;
    select(v);
    scrollTo(v, "smooth");
  });
  return {
    page,
    set(v) {
      const vals = values();
      vals.forEach((k) => list.append(page(k)));
      for (const c of list.children) c.hidden = !vals.includes(c.dataset.pane);
      current = v;
      tabs.value = v;
      scrollTo(v, "instant");
      fit();
    },
  };
}
