package io.github.seasah_design.sahra;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Presentation;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.hardware.display.DisplayManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputFilter;
import android.view.Display;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;

/**
 * A TV shows the big screen. A phone first says what the app does and asks for a name; then it shows the host's own player page, upright, with a button to
 * invite the others; the big screen runs unseen, and goes to a TV connected as a second display.
 */
public class MainActivity extends Activity implements Pages.Watcher, DisplayManager.DisplayListener {
    private static final int FILES = 1;

    private Pages pages;
    private DisplayManager displays;
    private Presentation tv;
    private boolean onTv;     // this device is a TV or a TV box: it only ever shows the big screen
    private boolean closing;
    private ValueCallback<Uri[]> filesAnswer;

    private LinearLayout root;
    private LinearLayout bar;
    private FrameLayout stage;
    private TextView toTv, retry, again;
    private LinearLayout offline, closed;
    private TextView opening;
    private ScrollView start;
    private EditText name;
    private boolean inviteNext; // the first thing to do in a new room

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

    /** A rounded box like those of the site. `main`: the one to press. */
    private GradientDrawable box(boolean main) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(getColor(main ? R.color.go : R.color.panel));
        shape.setCornerRadius(dp(14));
        if (!main) shape.setStroke(dp(2), getColor(R.color.line));
        return shape;
    }

    /** The site's own letters, also in Android's dialogs. */
    private void dress(View v) {
        if (v instanceof TextView) ((TextView) v).setTypeface(getResources().getFont(R.font.cairo));
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) dress(((ViewGroup) v).getChildAt(i));
    }

    private void show(AlertDialog.Builder dialog) { 
        AlertDialog shown = dialog.show();
        shown.getWindow().setBackgroundDrawable(new InsetDrawable(box(false), dp(20)));
        shown.getWindow().getDecorView().setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        dress(shown.getWindow().getDecorView());
    }

    private TextView button(int text, boolean main, View.OnClickListener onClick) {
        TextView b = new TextView(this);
        b.setBackground(box(main));
        b.setText(text);
        b.setTypeface(getResources().getFont(R.font.cairo));
        b.setTextColor(getColor(main ? R.color.go_text : R.color.text));
        b.setTextSize(15);
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(40));
        b.setPadding(dp(16), 0, dp(16), 0);
        b.setOnClickListener(onClick);
        b.setFocusable(true);
        b.setOnFocusChangeListener((v, on) -> { if (onTv) v.setScaleX(on ? 1.25f : 1); if (onTv) v.setScaleY(on ? 1.25f : 1); });
        return b;
    }

    private void build() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(getColor(R.color.night));
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); // whatever the language of the phone

        bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(12), dp(4), dp(12), dp(4));
        TextView invite = button(R.string.invite, true, (v) -> invite());
        toTv = button(R.string.to_tv, false, (v) -> openCast());
        LinearLayout.LayoutParams gap = new LinearLayout.LayoutParams(-2, -2);
        gap.setMarginEnd(dp(8));
        bar.addView(invite, gap);
        bar.addView(toTv);
        bar.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
        TextView close = button(R.string.close, false, (v) -> askToClose());
        close.setContentDescription(getString(R.string.close_question));
        bar.addView(close);
        root.addView(bar, new LinearLayout.LayoutParams(-1, -2));

        stage = new FrameLayout(this);
        root.addView(stage, new LinearLayout.LayoutParams(-1, 0, 1));

        opening = label(R.string.opening);
        opening.setBackgroundColor(getColor(R.color.night));
        stage.addView(opening, new FrameLayout.LayoutParams(-1, -1));

        retry = button(R.string.retry, true, (v) -> pages.open());
        offline = cover(label(R.string.offline), retry);

        again = button(R.string.new_room, true, (v) -> pages.open());
        closed = cover(label(R.string.app_name), again);

        buildStart();

        root.setOnApplyWindowInsetsListener((v, insets) -> { fit(insets); return insets; });
        setContentView(root);
    }

    /** The first screen of a phone: what happens this evening, a name, and one button. */
    private void buildStart() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        page.setPadding(dp(24), dp(16), dp(24), dp(16));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.icon_front);
        logo.setScaleX(1.9f); // the picture of the icon has a wide empty edge
        logo.setScaleY(1.9f);
        page.addView(logo, new LinearLayout.LayoutParams(dp(160), dp(160)));
        TextView title = label(R.string.app_name);
        title.setTypeface(getResources().getFont(R.font.lalezar));
        title.setTextSize(38);
        page.addView(title);

        for (int step : new int[] { R.string.step_start, R.string.step_friends, R.string.step_tv }) {
            TextView line = label(step);
            line.setTextSize(17);
            line.setGravity(Gravity.START);
            line.setPadding(0, dp(6), 0, 0);
            page.addView(line, new LinearLayout.LayoutParams(-1, -2));
        }

        name = new EditText(this);
        name.setTypeface(getResources().getFont(R.font.cairo));
        name.setTextColor(getColor(R.color.text));
        name.setHintTextColor(getColor(R.color.line));
        name.setHint(R.string.name);
        name.setTextSize(20);
        name.setSingleLine(true);
        name.setFilters(new InputFilter[] { new InputFilter.LengthFilter(16) }); // as many as the site takes
        name.setImeOptions(EditorInfo.IME_ACTION_GO);
        name.setOnEditorActionListener((v, action, key) -> { enter(); return true; });
        name.setBackground(box(false));
        name.setPadding(dp(16), dp(10), dp(16), dp(10));
        name.setText(getPreferences(MODE_PRIVATE).getString("name", ""));
        LinearLayout.LayoutParams wide = new LinearLayout.LayoutParams(-1, -2);
        wide.setMargins(0, dp(20), 0, dp(12));
        page.addView(name, wide);
        TextView go = button(R.string.start, true, (v) -> enter());
        go.setTextSize(20);
        go.setMinHeight(dp(56));
        page.addView(go, new LinearLayout.LayoutParams(-1, -2));

        start = new ScrollView(this);
        start.setFillViewport(true);
        start.setBackgroundColor(getColor(R.color.night));
        start.addView(page, new FrameLayout.LayoutParams(-1, -2));
        stage.addView(start, new FrameLayout.LayoutParams(-1, -1));
    }

    private void enter() {
        String typed = name.getText().toString().trim();
        if (typed.isEmpty()) { name.requestFocus(); getSystemService(InputMethodManager.class).showSoftInput(name, 0); return; }
        getPreferences(MODE_PRIVATE).edit().putString("name", typed).apply();
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(name.getWindowToken(), 0);
        inviteNext = true;
        pages.enter(typed);
    }

    private TextView label(int text) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTypeface(getResources().getFont(R.font.cairo));
        t.setTextColor(getColor(R.color.text));
        t.setTextSize(24);
        t.setGravity(Gravity.CENTER);
        return t;
    }

    /** A page of our own over the site's. */
    private LinearLayout cover(View... parts) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(getColor(R.color.night));
        box.setClickable(true);
        for (View part : parts) {
            LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(-2, -2);
            size.setMargins(dp(16), dp(10), dp(16), dp(10));
            box.addView(part, size);
        }
        stage.addView(box, new FrameLayout.LayoutParams(-1, -1));
        return box;
    }

    private void show(View cover, View focus, boolean yes) {
        boolean before = cover.getVisibility() == View.VISIBLE;
        cover.setVisibility(yes ? View.VISIBLE : View.GONE);
        if (yes && (!before || !cover.hasFocus())) focus.requestFocus(); // for the remote
    }

    private void draw() {
        if (closing) return;
        boolean waiting = !onTv && !pages.hasEntered(); // for the host to start
        boolean phone = !onTv && !waiting && pages.hasRoom();
        pages.phone.moveTo(stage);
        if (tv != null) pages.big.moveTo(tv.findViewById(android.R.id.content));
        else pages.big.moveTo(stage);
        // Unseen, the big screen still needs the shape it is made for.
        boolean unseen = tv == null && !onTv;
        pages.big.setLayoutParams(new FrameLayout.LayoutParams(unseen ? dp(870) : -1, unseen ? dp(412) : -1));
        // Only covered, never GONE: a page without a size would lay itself out again.
        pages.phone.setVisibility(phone ? View.VISIBLE : View.INVISIBLE);
        pages.big.setVisibility(unseen ? View.INVISIBLE : View.VISIBLE);
        bar.setVisibility(phone ? View.VISIBLE : View.GONE);
        toTv.setText(tv == null ? R.string.to_tv : R.string.stop_tv);
        start.setVisibility(waiting ? View.VISIBLE : View.GONE);
        opening.setVisibility(!onTv && !phone ? View.VISIBLE : View.GONE);
        show(offline, retry, !waiting && pages.isStarted() && pages.isOffline());
        show(closed, again, !waiting && !pages.isStarted());
        setRequestedOrientation(onTv ? ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        fillScreen(onTv);
        if (phone && inviteNext) { inviteNext = false; invite(); }
    }

    /** The QR code to hold up, and the link to send. */
    private void invite() {
        String link = pages.invitation();
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setPadding(dp(20), dp(20), dp(20), 0);
        TextView say = label(R.string.scan);
        say.setTextSize(19);
        say.setPadding(0, 0, 0, dp(12));
        box.addView(say);
        ImageView picture = new ImageView(this);
        picture.setImageBitmap(qr(link));
        picture.setContentDescription(getString(R.string.invite));
        box.addView(picture, new LinearLayout.LayoutParams(dp(250), dp(250)));
        TextView code = label(R.string.app_name);
        code.setText(pages.code());
        code.setTextSize(34);
        code.setLetterSpacing(0.2f);
        code.setPadding(0, dp(12), 0, 0);
        box.addView(code);
        show(new AlertDialog.Builder(this).setView(box)
            .setPositiveButton(R.string.send_link, (d, w) -> startActivity(Intent.createChooser(
                new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, link), null)))
            .setNegativeButton(R.string.done, null));
    }

    private static Bitmap qr(String text) {
        try {
            BitMatrix dots = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0);
            int size = dots.getWidth(), scale = Math.max(1, 700 / size);
            Bitmap picture = Bitmap.createBitmap(size * scale, size * scale, Bitmap.Config.RGB_565);
            for (int y = 0; y < size * scale; y++) for (int x = 0; x < size * scale; x++) {
                picture.setPixel(x, y, dots.get(x / scale, y / scale) ? Color.BLACK : Color.WHITE);
            }
            return picture;
        } catch (WriterException e) {
            throw new IllegalStateException(e);
        }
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

    /** Opens the phone's own list of TVs, to connect and to disconnect: Android lets no app do that by itself. Not every phone has it at the same place. */
    private void openCast() {
        for (String action : new String[] { Settings.ACTION_CAST_SETTINGS, "com.samsung.wfd.LAUNCH_WFD_PICKER_DLG", "android.settings.WIFI_DISPLAY_SETTINGS" }) {
            try {
                startActivity(new Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            } catch (ActivityNotFoundException | SecurityException e) { /* try the next */ }
        }
        Toast.makeText(this, R.string.no_cast, Toast.LENGTH_LONG).show();
    }

    // ---------- from the pages ----------

    @Override public void onChange() { draw(); }

    @Override public void onLost() {
        pages.detach(this);
        ((App) getApplication()).closePages();
        pages = ((App) getApplication()).pages();
        pages.attach(this, this);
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
        askToClose();
    }

    private void askToClose() {
        if (!pages.isStarted() || (!onTv && !pages.hasEntered())) { close(); return; }
        AlertDialog.Builder question = new AlertDialog.Builder(this).setNegativeButton(R.string.no, null);
        if (tv == null) question.setMessage(R.string.close_question).setPositiveButton(R.string.yes, (d, w) -> close());
        else question.setMessage(R.string.close_with_tv).setPositiveButton(R.string.close_and_stop, (d, w) -> { openCast(); close(); });
        show(question);
    }

    private void close() {
        closing = true;
        finishAndRemoveTask();
    }
}
