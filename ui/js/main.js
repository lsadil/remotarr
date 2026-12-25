import { hydrateIcons } from "./core.js";
import { has, androidApp, syncWatcher } from "./state.js";
import { titles, applyServices, showView } from "./nav.js";
import { updateDest, openShared } from "./upload.js";
import { openSettings } from "./settings-page.js";

hydrateIcons();
updateDest();
applyServices();
// Android hands over notification taps and shared torrents on cold start (take*) or via these hooks (onNewIntent).
window.remotarrOpen = (v) => { if (titles[v]) showView(v); };
window.remotarrShared = () => openShared(androidApp?.takeShared?.());
const launchView = androidApp?.takeLaunchView?.() || "";
showView(titles[launchView] ? launchView : "library");
if (!Object.values(has).some((h) => h())) openSettings();
else window.remotarrShared();
syncWatcher();
