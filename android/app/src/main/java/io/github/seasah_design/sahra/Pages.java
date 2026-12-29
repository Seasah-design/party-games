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
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

/**
 * The big screen and the host's own phone: two pages of the same site, side by side.
 * The host's phone joins the room over the network like every other phone, so the site needs nothing extra.
 */
class Pages {
    static final String ORIGIN = "https://party-hunt.sahra-games-hunt.workers.dev";
    private static final String GAMES = ORIGIN + "/party/"; // the secret game is a switch in there
    private static final int PATIENCE = 25; // seconds to open a room before saying that there is no internet

    // The big screen keeps its room in this tab's storage: see save() in engine/lobby.js.
    private static final String READ_CODE =
        "(() => { try { return JSON.parse(sessionStorage.getItem('party-host')).code; } catch (e) { return ''; } })()";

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
    private boolean started; // false once the host has closed the room
    private String code = "";
    private String name;     // the host as a player, once they have started
    private int waited;
    private boolean offline;

    Pages(Context app) {
        this.app = app;
        bigContext = new MutableContextWrapper(app);
        phoneContext = new MutableContextWrapper(app);
        boolean onTv = MainActivity.isTv(app);
        big = new Page(bigContext, true, onTv);
        phone = new Page(phoneContext, false, false);
        big.setWebViewClient(new Client(true));
        phone.setWebViewClient(new Client(false));
        big.setWebChromeClient(new Chrome());
        phone.setWebChromeClient(new Chrome());
        open();
        handler.postDelayed(this::readCode, 1000);
    }

    /** Also after a problem, and for a new room. */
    void open() {
        started = true;
        offline = false;
        waited = 0;
        big.loadUrl(GAMES + "host");
        changed();
    }

    /** The host starts, and is in the room at once: no code to type and nothing to fill in. */
    void enter(String as) {
        name = as;
        if (!started) open();
        loadPhone();
        changed();
    }

    /** The page of a phone goes straight into the room it finds here: see runPhone() in engine/phone.js. */
    private void loadPhone() {
        if (code.isEmpty() || name == null) { phone.loadUrl("about:blank"); return; }
        String me = JSONObject.quote(name), link = invitation();
        big.evaluateJavascript("localStorage.setItem('party-name', JSON.stringify(" + me + "));"
            + "localStorage.setItem('party-room', JSON.stringify({ code: '" + code + "', name: " + me + ", far: false }))",
            (done) -> phone.loadUrl(link));
    }

    /** The room is closed. */
    private void stop() {
        started = false;
        name = null;
        big.loadUrl("about:blank");
        changed();
    }

    boolean isStarted() { return started; }
    boolean hasEntered() { return name != null; }
    boolean hasRoom() { return !code.isEmpty(); }
    boolean isOffline() { return offline; }
    String code() { return code; }

    /** What a guest opens. */
    String invitation() { return GAMES + "play#" + code; }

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
            if (!started || !now.matches("[A-Z]{4}")) now = "";
            if (started && now.isEmpty() && ++waited == PATIENCE) { offline = true; changed(); }
            if (now.equals(code)) return;
            waited = 0;
            offline = offline && now.isEmpty();
            code = now;
            loadPhone();
            changed();
        });
        handler.postDelayed(this::readCode, 1000);
    }

    /** "host" for .../host and .../host.html, nothing for a folder. */
    private static String lastPart(Uri uri) {
        String path = uri.getPath();
        return path == null ? "" : path.substring(path.lastIndexOf('/') + 1).replace(".html", "");
    }

    private class Client extends WebViewClient {
        private final boolean isBig;
        Client(boolean isBig) { this.isBig = isBig; }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!uri.toString().startsWith(ORIGIN + "/")) {
                try {
                    app.startActivity(new Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (ActivityNotFoundException e) { /* nothing opens it */ }
                return true;
            }
            String page = lastPart(uri);
            // The host's phone only plays: the menu and a second big screen don't belong there.
            if (!isBig) return !page.equals("play") && !page.equals("h");
            // The menu of the site is for the browser. Here it means that the room is closed.
            String local = uri.getFragment();
            if (!uri.toString().startsWith(GAMES) || !(page.isEmpty() || page.equals("index")) || (local != null && local.startsWith("local-"))) return false;
            handler.post(Pages.this::stop);
            return true;
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) { if (isBig) changed(); }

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
