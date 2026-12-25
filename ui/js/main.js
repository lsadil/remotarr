import { hydrateIcons } from "./core.js";
import { has, androidApp, syncWatcher } from "./state.js";
import { titles, applyServices, showView } from "./nav.js";
import { updateDest } from "./upload.js";
import { openSettings } from "./settings-page.js";

// ================================================================== start
hydrateIcons();
updateDest();
applyServices();
// A tapped notification opens its tab (cold start: asked here; app already open: remotarrOpen).
window.remotarrOpen = (v) => { if (titles[v]) showView(v); };
const launchView = androidApp?.takeLaunchView?.() || "";
showView(titles[launchView] ? launchView : "library"); // falls back to the first tab that's on
if (!Object.values(has).some((h) => h())) openSettings();
syncWatcher();
