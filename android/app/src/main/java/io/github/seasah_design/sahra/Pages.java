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

/**
 * The big screen and the host's own phone: two pages of the same site, side by side.
 * The host's phone joins the room over the network like every other phone, so the site needs nothing extra.
 */
class Pages {
    static final String ORIGIN = "https://party-hunt.sahra-games-hunt.workers.dev";
    private static final String HUNT = ORIGIN + "/";         // the secret game: makes its code, then leads to the games
    private static final String GAMES = ORIGIN + "/party/";  // the other games
    private static final int PATIENCE = 25; // seconds to open a room before saying that there is no internet

    // "CODE hunt": the big screen keeps its room in this tab's storage (save() in engine/lobby.js). The second
    // part is there only when the evening was started together with the secret game (hunt/eyes.js).
    private static final String READ_ROOM =
        "(() => { try { return JSON.parse(sessionStorage.getItem('party-host')).code + ' '"
        + " + (sessionStorage.getItem('hunt-with') === '1' ? JSON.parse(localStorage.getItem('hunt-house')).id : ''); }"
        + " catch (e) { return ''; } })()";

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
    private boolean started; // the host has chosen what to play
    private String start = "";
    private String code = "", house = "";
    private int waited;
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
        handler.postDelayed(this::readRoom, 1000);
    }

    void start(boolean withHunt) {
        started = true;
        start = withHunt ? HUNT : GAMES + "host?hunt=0";
        open();
    }

    /** Also after a problem. */
    void open() {
        offline = false;
        waited = 0;
        big.loadUrl(start);
        changed();
    }

    /** Back to the choice at the start. */
    private void stop() {
        started = false;
        big.loadUrl("about:blank");
        changed();
    }

    boolean isStarted() { return started; }
    boolean hasRoom() { return !code.isEmpty(); }
    boolean isOffline() { return offline; }
    String code() { return code; }

    /** What a guest opens. With the secret game, its page leads on into the room. */
    String invitation() { return house.isEmpty() ? GAMES + "play#" + code : HUNT + "h#" + house; }

    /** Whether the big page is the big screen of the games, and not the page of the secret game. */
    boolean isHosting() {
        String url = big.getUrl();
        return url == null || lastPart(Uri.parse(url)).equals("host");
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

    private void readRoom() {
        big.evaluateJavascript(READ_ROOM, (json) -> {
            String[] now = (json == null ? "" : json.replace("\"", "")).split(" ");
            boolean open = started && now[0].matches("[A-Z]{4}");
            String newCode = open ? now[0] : "", newHouse = open && now.length > 1 && now[1].matches("[a-z2-9]{20}") ? now[1] : "";
            if (started && !open && isHosting() && ++waited == PATIENCE) { offline = true; changed(); }
            if (newCode.equals(code) && newHouse.equals(house)) return;
            waited = 0;
            offline = offline && !open;
            code = newCode;
            house = newHouse;
            phone.loadUrl(open ? invitation() : "about:blank");
            changed();
        });
        handler.postDelayed(this::readRoom, 1000);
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
            if (!uri.toString().startsWith(HUNT)) {
                try {
                    app.startActivity(new Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (ActivityNotFoundException e) { /* nothing opens it */ }
                return true;
            }
            String page = lastPart(uri);
            // The host's phone only plays: the menu and a second big screen don't belong there.
            if (!isBig) return !page.equals("play") && !page.equals("h");
            // The menu of the site is for the browser. Here the room is closed, so the host chooses again.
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
