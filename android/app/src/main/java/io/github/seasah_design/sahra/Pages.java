package io.github.seasah_design.sahra;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * The big screen and the host's own phone: two pages of the same site, side by side.
 * The host's phone joins the room over the network like every other phone, so the site needs nothing extra.
 */
class Pages {
    static final String ORIGIN = "https://seasah-design.github.io";
    private static final String SITE = ORIGIN + "/party-games/";
    // The version with the leader's phone. Once it is the real site, try/ is gone and the app goes to SITE by itself.
    private static final String TRIAL = SITE + "try/";

    // The big screen keeps its room in this tab's storage: see save() in engine/lobby.js.
    private static final String READ_CODE =
        "(() => { try { return JSON.parse(sessionStorage.getItem('party-host')).code || ''; } catch (e) { return ''; } })()";

    interface Watcher {
        void onChange();
        void onChooseFiles(ValueCallback<Uri[]> answer, WebChromeClient.FileChooserParams params);
        void onLost();
    }

    private final Context app;
    private final MutableContextWrapper bigContext, phoneContext;
    final Page big, phone;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Watcher watcher;
    private String site = TRIAL;
    private String code = "";
    private boolean offline;

    Pages(Context app) {
        this.app = app;
        bigContext = new MutableContextWrapper(app);
        phoneContext = new MutableContextWrapper(app);
        boolean onTv = MainActivity.isTv(app);
        big = new Page(bigContext, onTv);
        phone = new Page(phoneContext, false);
        big.setWebViewClient(new Client(true));
        phone.setWebViewClient(new Client(false));
        big.setWebChromeClient(new Chrome());
        phone.setWebChromeClient(new Chrome());
        open();
        handler.postDelayed(this::readCode, 1000);
    }

    void open() {
        offline = false;
        big.loadUrl(site + "host.html");
        changed();
    }

    boolean hasRoom() { return !code.isEmpty(); }
    boolean isOffline() { return offline; }

    /** Whether the big page shows the big screen, and not the menu or the join form. */
    boolean isHosting() {
        String url = big.getUrl();
        return url == null || "/host.html".equals(lastPart(Uri.parse(url)));
    }

    /** The context is where the pages show their dialogs. */
    void attach(Context context, Watcher to) {
        watcher = to;
        bigContext.setBaseContext(context);
        phoneContext.setBaseContext(context);
    }

    void detach(Watcher from) {
        if (watcher != from) return;
        watcher = null;
        big.moveTo(null);
        phone.moveTo(null);
        bigContext.setBaseContext(app);
        phoneContext.setBaseContext(app);
    }

    void destroy() {
        handler.removeCallbacksAndMessages(null);
        watcher = null;
        big.moveTo(null);
        phone.moveTo(null);
        big.destroy();
        phone.destroy();
    }

    private void changed() { if (watcher != null) watcher.onChange(); }

    private void readCode() {
        big.evaluateJavascript(READ_CODE, (json) -> {
            String now = json == null ? "" : json.replace("\"", "");
            if (!now.matches("[A-Z]{4}")) now = "";
            if (now.equals(code)) return;
            code = now;
            phone.loadUrl(code.isEmpty() ? "about:blank" : site + "play.html#" + code);
            changed();
        });
        handler.postDelayed(this::readCode, 1000);
    }

    private static String lastPart(Uri uri) {
        String path = uri.getPath();
        return path == null ? "" : path.substring(path.lastIndexOf('/') + 1).replaceAll("^(.+)$", "/$1");
    }

    private class Client extends WebViewClient {
        private final boolean isBig;
        Client(boolean isBig) { this.isBig = isBig; }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!uri.toString().startsWith(SITE)) {
                try {
                    app.startActivity(new Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (ActivityNotFoundException e) { /* nothing opens it */ }
                return true;
            }
            // The host's phone only ever plays: the menu and a second big screen don't belong there.
            return !isBig && !"/play.html".equals(lastPart(uri));
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) { if (isBig) changed(); }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (!isBig || !request.isForMainFrame() || response.getStatusCode() != 404 || site.equals(SITE)) return;
            site = SITE;
            open();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!isBig || !request.isForMainFrame()) return;
            offline = true;
            changed();
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Both pages share one process, so both are gone.
            handler.post(() -> { if (watcher != null) watcher.onLost(); });
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> answer, FileChooserParams params) {
            if (watcher == null) return false;
            watcher.onChooseFiles(answer, params);
            return true;
        }
    }
}
