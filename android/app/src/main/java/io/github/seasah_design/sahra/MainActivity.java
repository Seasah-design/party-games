package io.github.seasah_design.sahra;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Presentation;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.GradientDrawable;
import android.hardware.display.DisplayManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Display;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Shows the big screen, or the host's own phone. With a TV connected as a second display
 * (cable or wireless), the big screen goes there and this phone is free to play.
 */
public class MainActivity extends Activity implements Pages.Watcher, DisplayManager.DisplayListener {
    private static final int FILES = 1;

    private Pages pages;
    private DisplayManager displays;
    private Presentation tv;
    private boolean onTv;     // this device is a TV or a TV box: it only ever shows the big screen
    private boolean playing; // the host looks at their own phone
    private boolean closing;
    private ValueCallback<Uri[]> filesAnswer;

    private LinearLayout root;
    private LinearLayout bar;
    private FrameLayout stage;
    private TextView toPhone, toBig, toTv, retry;
    private LinearLayout offline;

    static boolean isTv(Context context) {
        return context.getPackageManager().hasSystemFeature(PackageManager.FEATURE_LEANBACK);
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        onTv = isTv(this);
        build();
        displays = getSystemService(DisplayManager.class);
        displays.registerDisplayListener(this, null);
        pages = ((App) getApplication()).pages();
        pages.attach(this, this);
        startForegroundService(new Intent(this, RoomService.class));
        findTv();
    }

    @Override
    protected void onDestroy() {
        displays.unregisterDisplayListener(this);
        pages.detach(this);
        if (tv != null) tv.dismiss();
        tv = null;
        if (closing) {
            ((App) getApplication()).closePages();
            stopService(new Intent(this, RoomService.class));
        }
        super.onDestroy();
    }

    // ---------- what is on this phone ----------

    private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private TextView button(int text, View.OnClickListener onClick) {
        TextView b = new TextView(this);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(getColor(R.color.icon_back));
        shape.setCornerRadius(dp(20));
        b.setBackground(shape);
        b.setText(text);
        b.setTextColor(Color.BLACK);
        b.setTextSize(15);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(40));
        b.setPadding(dp(16), 0, dp(16), 0);
        b.setOnClickListener(onClick);
        return b;
    }

    private void build() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(getColor(R.color.night));

        bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(12), dp(4), dp(12), dp(4));
        toBig = button(R.string.big_screen, (v) -> { playing = false; draw(); });
        toTv = button(R.string.to_tv, (v) -> openCast());
        LinearLayout.LayoutParams gap = new LinearLayout.LayoutParams(-2, -2);
        gap.setMarginEnd(dp(8));
        bar.addView(toBig, gap);
        bar.addView(toTv);
        root.addView(bar, new LinearLayout.LayoutParams(-1, -2));

        stage = new FrameLayout(this);
        root.addView(stage, new LinearLayout.LayoutParams(-1, 0, 1));

        toPhone = button(R.string.my_phone, (v) -> { playing = true; draw(); });
        toPhone.setAlpha(0.85f);
        FrameLayout.LayoutParams corner = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.LEFT);
        corner.setMargins(dp(10), 0, 0, dp(10));
        stage.addView(toPhone, corner);

        offline = new LinearLayout(this);
        offline.setOrientation(LinearLayout.VERTICAL);
        offline.setGravity(Gravity.CENTER);
        offline.setBackgroundColor(getColor(R.color.night));
        TextView text = new TextView(this);
        text.setText(R.string.offline);
        text.setTextColor(Color.WHITE);
        text.setTextSize(22);
        text.setGravity(Gravity.CENTER);
        text.setPadding(0, 0, 0, dp(16));
        offline.addView(text);
        retry = button(R.string.retry, (v) -> pages.open());
        retry.setFocusable(true);
        offline.addView(retry, new LinearLayout.LayoutParams(-2, -2));
        stage.addView(offline, new FrameLayout.LayoutParams(-1, -1));

        root.setOnApplyWindowInsetsListener((v, insets) -> { fit(insets); return insets; });
        setContentView(root);
    }

    /** Whether this phone shows the host's own phone page. */
    private boolean showsPhone() { return !onTv && pages.hasRoom() && (playing || tv != null); }

    private void draw() {
        if (closing) return;
        boolean phone = showsPhone();
        boolean bigHere = !phone && tv == null;
        if (tv != null) pages.big.moveTo(tv.findViewById(android.R.id.content));
        else pages.big.moveTo(stage);
        pages.phone.moveTo(stage);
        // Only covered, never GONE: a page without a size would lay itself out again.
        pages.phone.setVisibility(phone ? View.VISIBLE : View.INVISIBLE);
        pages.big.setVisibility(bigHere || tv != null ? View.VISIBLE : View.INVISIBLE);
        bar.setVisibility(phone && tv == null ? View.VISIBLE : View.GONE);
        toPhone.setVisibility(bigHere && !onTv && pages.hasRoom() ? View.VISIBLE : View.GONE);
        boolean wasOffline = offline.getVisibility() == View.VISIBLE;
        offline.setVisibility(pages.isOffline() ? View.VISIBLE : View.GONE);
        if (pages.isOffline() && !wasOffline) retry.requestFocus(); // for the remote
        setRequestedOrientation(phone ? ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT
            : bigHere && pages.isHosting() ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            : ActivityInfo.SCREEN_ORIENTATION_FULL_USER);
        fillScreen(bigHere);
    }

    private void fillScreen(boolean fill) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            getWindow().setDecorFitsSystemWindows(false);
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (fill) c.hide(WindowInsets.Type.systemBars()); else c.show(WindowInsets.Type.systemBars());
        } else {
            root.setSystemUiVisibility(!fill ? 0 : View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    /** Keeps the page clear of the camera hole, the system bars and the keyboard. */
    private void fit(WindowInsets insets) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            root.setPadding(i.left, i.top, i.right, i.bottom);
        } else {
            root.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
        }
    }

    // ---------- the TV ----------

    private void findTv() {
        if (onTv) { draw(); return; }
        Display[] found = displays.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION);
        Display display = found.length > 0 ? found[0] : null;
        if (tv != null && (display == null || tv.getDisplay().getDisplayId() != display.getDisplayId())) {
            pages.big.moveTo(null);
            tv.dismiss();
            tv = null;
        }
        if (tv == null && display != null) {
            Presentation next = new Presentation(this, display, R.style.Theme_Sahra);
            next.setContentView(new FrameLayout(next.getContext()));
            next.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            try {
                next.show();
                tv = next;
            } catch (WindowManager.InvalidDisplayException e) { /* gone again already */ }
        }
        draw();
    }

    @Override public void onDisplayAdded(int id) { findTv(); }
    @Override public void onDisplayRemoved(int id) { findTv(); }
    @Override public void onDisplayChanged(int id) { }

    /** Opens the phone's own list of TVs. Not every phone has it at the same place. */
    private void openCast() {
        for (String action : new String[] { Settings.ACTION_CAST_SETTINGS, "com.samsung.wfd.LAUNCH_WFD_PICKER_DLG", "android.settings.WIFI_DISPLAY_SETTINGS" }) {
            try {
                startActivity(new Intent(action));
                return;
            } catch (ActivityNotFoundException | SecurityException e) { /* try the next */ }
        }
        Toast.makeText(this, R.string.no_cast, Toast.LENGTH_LONG).show();
    }

    // ---------- from the pages ----------

    @Override public void onChange() {
        if (!pages.hasRoom()) playing = false;
        draw();
    }

    @Override public void onLost() {
        pages.detach(this);
        ((App) getApplication()).closePages();
        pages = ((App) getApplication()).pages();
        pages.attach(this, this);
        playing = false;
        draw();
    }

    @Override public void onChooseFiles(ValueCallback<Uri[]> answer, WebChromeClient.FileChooserParams params) {
        if (filesAnswer != null) filesAnswer.onReceiveValue(null);
        filesAnswer = answer;
        Intent choose = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() != WebChromeClient.FileChooserParams.MODE_OPEN);
        try {
            startActivityForResult(choose, FILES);
        } catch (ActivityNotFoundException e) {
            filesAnswer = null;
            answer.onReceiveValue(null);
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (request != FILES || filesAnswer == null) return;
        Uri[] files = null;
        if (result == RESULT_OK && data != null && data.getClipData() != null) {
            files = new Uri[data.getClipData().getItemCount()];
            for (int i = 0; i < files.length; i++) files[i] = data.getClipData().getItemAt(i).getUri();
        } else if (result == RESULT_OK && data != null && data.getData() != null) {
            files = new Uri[] { data.getData() };
        }
        filesAnswer.onReceiveValue(files);
        filesAnswer = null;
    }

    @Override public void onBackPressed() {
        if (playing && tv == null) { playing = false; draw(); return; }
        if (!pages.hasRoom()) { close(); return; }
        new AlertDialog.Builder(this).setMessage(R.string.close_question)
            .setPositiveButton(R.string.yes, (d, w) -> close())
            .setNegativeButton(R.string.no, null).show();
    }

    private void close() {
        closing = true;
        finishAndRemoveTask();
    }
}
