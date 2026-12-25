import { hydrateIcons } from "./core.js";
import { has, androidApp, syncWatcher } from "./state.js";
import { applyServices, showView, hasView } from "./nav.js";
import "./library.js";
import "./discover.js";
import "./activity.js";
import "./downloads.js";
import "./search.js";
import { updateDest, openShared } from "./upload.js";
import { openSettings } from "./settings-page.js";

hydrateIcons();
updateDest();
applyServices();
// Android hands over notification taps and shared torrents on cold start (take*) or via these hooks (onNewIntent).
window.remotarrOpen = (v) => { if (hasView(v)) showView(v); };
window.remotarrShared = () => openShared(androidApp?.takeShared?.());
const launchView = androidApp?.takeLaunchView?.() || "";
showView(hasView(launchView) ? launchView : "library");
if (!Object.values(has).some((h) => h())) openSettings();
else window.remotarrShared();
syncWatcher();
