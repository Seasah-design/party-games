package io.github.seasah_design.sahra;

import android.annotation.SuppressLint;
import android.content.Context;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.Collections;

/** A page of the site that keeps running when nobody can see it. */
@SuppressLint("ViewConstructor")
class Page extends WebView {
    // The app is always full screen and may always play sound, so the site needn't ask for a first press.
    private static final String AT_START =
        "Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false });"
        + "Object.defineProperty(Navigator.prototype, 'userActivation', { get: () => ({ hasBeenActive: true, isActive: true }) });";

    // A TV tells its pages that it is 960 wide, too little for the big screen's layout. This gives it a laptop's 1280.
    private static final String ON_TV =
        "new MutationObserver((_, watch) => {"
        + "  const tag = document.querySelector('meta[name=viewport]');"
        + "  if (tag) { watch.disconnect(); tag.content = 'width=1280'; }"
        + "}).observe(document, { childList: true, subtree: true });";

    // The host's own phone. The way back to the site's menu leads nowhere here, the host is where the big screen is,
    // and leaves with the app's own button. Not in frames: the secret game's page needs its button to go back.
    private static final String ON_PHONE =
        "if (window === top) addEventListener('DOMContentLoaded', () => {"
        + "  const s = document.createElement('style');"
        + "  s.textContent = '.top a[href^=\\'index.html\\'], .farCheck, .phone > .top > button:last-child { display: none !important; }';"
        + "  document.head.append(s);"
        + "});";

    @SuppressLint("SetJavaScriptEnabled")
    Page(Context context, boolean isBig, boolean onTv) {
        super(context);
        setBackgroundColor(context.getColor(R.color.night));
        WebSettings s = getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100); // a large system font would push the big screen's layout apart
        s.setAllowFileAccess(false);
        // Android may otherwise stop the page's process first when another app needs memory.
        setRendererPriorityPolicy(RENDERER_PRIORITY_IMPORTANT, false);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(this, AT_START + (!isBig ? ON_PHONE : onTv ? ON_TV : ""), Collections.singleton(Pages.ORIGIN));
        }
    }

    /** A hidden page gets slow timers, and the players would lose the room. So it is never told. */
    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(View.VISIBLE);
    }

    void moveTo(ViewGroup parent) {
        ViewGroup now = (ViewGroup) getParent();
        if (now == parent) return;
        if (now != null) now.removeView(this);
        if (parent != null) parent.addView(this, 0, new ViewGroup.LayoutParams(-1, -1));
    }
}
