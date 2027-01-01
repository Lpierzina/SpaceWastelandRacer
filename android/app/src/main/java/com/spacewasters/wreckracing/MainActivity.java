package com.spacewasters.wreckracing;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Rect;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Surface;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * The game in a full-screen web view. The game's files are inside the app and are served to the view from an https
 * address that never leaves the phone, because motion sensors (tilt steering) only work on secure pages.
 * src/platform/android.ts is the game's side of the bridge. The app is free, with the full game for sale inside: Shop.
 */
public final class MainActivity extends Activity {
    /** set aside by Google for apps' own files. The save belongs to this address: changing it would lose every save */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    /** the oldest web view that runs the game's code (ES2022) */
    private static final int OLDEST_WEBVIEW = 94;
    private static final int PICK_FILE = 1, SAVE_FILE = 2, ASK_MIC = 3;

    private WebView web;
    private Shop shop;
    private boolean racing;
    private ValueCallback<Uri[]> picking;
    private String saving;
    /** the game waiting to hear whether it may use the microphone */
    private PermissionRequest asking;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        // steering by tilt never touches the screen, so the phone would dim and lock in the middle of a race
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        shop = Shops.open(this, () -> tell("shop"));
        start();
    }

    private void start() {
        if (webViewVersion() < OLDEST_WEBVIEW) {
            TextView t = new TextView(this);
            t.setText(R.string.old_webview);
            t.setTextColor(Color.WHITE);
            t.setTextSize(18);
            t.setGravity(Gravity.CENTER);
            t.setPadding(80, 80, 80, 80);
            setContentView(t);
            return;
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.space));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(v -> true); // no text selection under a thumb held on a button
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // the save
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setTextZoom(100); // the game has its own text size setting; the phone's would break the layouts
        web.addJavascriptInterface(new Bridge(), "spacewastersAndroid");
        web.addJavascriptInterface(shop.new Bridge(), "spacewastersShop");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Files());
        web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> edges());
        setContentView(web);
        web.requestFocus();
        web.loadUrl(HOME);
    }

    private static int webViewVersion() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        try {
            return p == null ? 0 : Integer.parseInt(p.versionName.split("\\.")[0]);
        } catch (RuntimeException e) {
            return Integer.MAX_VALUE; // a build with a name of its own: let it try
        }
    }

    // ---------------------------------------------------------------- full screen, back, pausing

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideBars();
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    /** The way round the phone is held now. Not SCREEN_ORIENTATION_LOCKED: that would keep the home screen's upright one when the player comes back mid-race. */
    @SuppressWarnings("deprecation")
    private int sideways() {
        int r = (Build.VERSION.SDK_INT >= 30 ? getDisplay() : getWindowManager().getDefaultDisplay()).getRotation();
        return r == Surface.ROTATION_0 || r == Surface.ROTATION_90 ? ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE;
    }

    /** in a race the whole screen is the thumb stick's and the buttons': a drag from the edge is steering, not "back" */
    private void edges() {
        if (web == null || Build.VERSION.SDK_INT < 29) return;
        List<Rect> all = Collections.singletonList(new Rect(0, 0, web.getWidth(), web.getHeight()));
        web.setSystemGestureExclusionRects(racing ? all : Collections.<Rect>emptyList());
    }

    /** the game decides what back does: pause, the screen before, or leaving the app from the title screen */
    private void back() {
        if (web == null) finish();
        else tell("back");
    }

    /** something for the game to hear, as an event on its page */
    private void tell(String what) {
        if (web != null) web.evaluateJavascript("dispatchEvent(new Event('spacewasters:" + what + "'))", null);
    }

    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation") // only phones before Android 13 come here: later ones use the callback set in onCreate
    public void onBackPressed() {
        back();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        boolean done = super.dispatchKeyEvent(e);
        // the game reads controllers itself. Android would turn a button nobody took into "back" (B) or a tap (A) as well
        return done || KeyEvent.isGamepadButton(e.getKeyCode());
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause(); // the page is hidden: the game pauses the race and its sound
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        shop.look(false);
    }

    @Override
    protected void onDestroy() {
        shop.close();
        if (web != null) web.destroy();
        web = null; // the shop may still hear from Google
        super.onDestroy();
    }

    // ---------------------------------------------------------------- the game's side of the bridge

    private final class Bridge {
        /** on the track (or paused on it): the screen keeps the way up it has, and the edges are for steering */
        @JavascriptInterface
        public void racing(boolean on) {
            runOnUiThread(() -> {
                racing = on;
                setRequestedOrientation(on ? sideways() : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                edges();
            });
        }

        /** back on the title screen */
        @JavascriptInterface
        public void leave() {
            runOnUiThread(() -> moveTaskToBack(true));
        }

        /** Settings › Save data › Export: the phone asks where to put the file */
        @JavascriptInterface
        public void saveFile(String name, String text) {
            runOnUiThread(() -> {
                saving = text;
                open(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE_FILE);
            });
        }
    }

    private boolean open(Intent i, int request) {
        try {
            startActivityForResult(i, request);
            return true;
        } catch (RuntimeException e) { // no app for files on this device
            Toast.makeText(this, R.string.not_exported, Toast.LENGTH_LONG).show();
            return false;
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri file = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == PICK_FILE && picking != null) {
            picking.onReceiveValue(file == null ? null : new Uri[] {file});
            picking = null;
        } else if (request == SAVE_FILE && saving != null) {
            if (file != null) write(file, saving);
            saving = null;
        }
    }

    private void write(Uri file, String text) {
        int said = R.string.exported;
        try (OutputStream out = getContentResolver().openOutputStream(file, "wt")) {
            if (out == null) throw new IOException("no file");
            out.write(text.getBytes(StandardCharsets.UTF_8));
        } catch (IOException | RuntimeException e) {
            said = R.string.not_exported;
        }
        Toast.makeText(this, said, Toast.LENGTH_LONG).show();
    }

    /** the player's answer about the microphone */
    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request != ASK_MIC || asking == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) asking.grant(MIC);
        else asking.deny();
        asking = null;
    }

    private static final String[] MIC = {PermissionRequest.RESOURCE_AUDIO_CAPTURE};

    private final class Files extends WebChromeClient {
        /** the microphone, for the voice chat of a private room: the game asks when the player joins one. Nothing else is given */
        @Override
        public void onPermissionRequest(PermissionRequest r) {
            if (!HOST.equals(r.getOrigin().getHost()) || !Arrays.equals(r.getResources(), MIC)) {
                r.deny();
            } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                r.grant(MIC);
            } else {
                if (asking != null) asking.deny();
                asking = r;
                requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, ASK_MIC);
            }
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest r) {
            if (r == asking) asking = null;
        }

        /** Settings › Save data › Import */
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> chosen, FileChooserParams params) {
            if (picking != null) picking.onReceiveValue(null);
            picking = chosen;
            // any file: phones don't agree on what type a .json is. The game turns away a file that isn't a save
            if (!open(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK_FILE)) picking = null;
            return picking != null;
        }
    }

    // ---------------------------------------------------------------- the game's files

    private final class Pages extends WebViewClient {
        private final Map<String, String> types = Map.of("html", "text/html", "js", "text/javascript", "css", "text/css",
            "webp", "image/webp", "png", "image/png", "jpg", "image/jpeg", "svg", "image/svg+xml",
            "woff2", "font/woff2", "txt", "text/plain", "webmanifest", "application/manifest+json");

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!HOST.equals(url.getHost())) return null;
            String path = url.getPath() == null ? "" : url.getPath().substring(1);
            String type = types.get(path.substring(path.lastIndexOf('.') + 1));
            try {
                return new WebResourceResponse(type == null ? "application/octet-stream" : type,
                    type != null && type.startsWith("text/") ? "utf-8" : null, getAssets().open(path));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.<String, String>emptyMap(), null);
            }
        }

        /** links out of the game open in the phone's browser */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (HOST.equals(request.getUrl().getHost())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
            } catch (RuntimeException e) { /* no browser */ }
            return true;
        }

        /** the phone ran out of memory (or the view crashed): start the game again instead of closing the app */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            Log.w("SpaceWasters", "the page stopped: " + (detail.didCrash() ? "it crashed" : "the phone took its memory back"));
            view.destroy();
            web = null;
            racing = false;
            start();
            return true;
        }
    }
}
