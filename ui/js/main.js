import { hydrateIcons } from "./core.js";
import { has, androidApp, syncWatcher } from "./state.js";
import { titles, applyServices, showView } from "./nav.js";
import { updateDest } from "./upload.js";
import { openSettings } from "./settings-page.js";

hydrateIcons();
updateDest();
applyServices();
// Notification taps: takeLaunchView on cold start, remotarrOpen (from onNewIntent) when already open.
window.remotarrOpen = (v) => { if (titles[v]) showView(v); };
const launchView = androidApp?.takeLaunchView?.() || "";
showView(titles[launchView] ? launchView : "library");
if (!Object.values(has).some((h) => h())) openSettings();
syncWatcher();
