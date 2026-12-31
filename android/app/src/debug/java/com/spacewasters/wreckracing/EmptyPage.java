package com.spacewasters.wreckracing;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;

/** The test app only, for tools/android/try.mjs: a web view with nothing in it. What the phone does with this one is not the game's doing. */
public final class EmptyPage extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        web.loadData("empty", "text/plain", "utf-8");
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
