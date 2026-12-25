# R8 would otherwise strip or rename the JS bridge's methods.
-keepclassmembers class dev.adil.remotarr.MainActivity$Bridge {
   @android.webkit.JavascriptInterface <methods>;
}
