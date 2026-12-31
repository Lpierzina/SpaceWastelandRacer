package com.spacewasters.wreckracing;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.JavascriptInterface;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The full game, for sale once inside the free app. This is what the game hears of it (src/platform/android.ts), and the
 * phone's own memory of the purchase, so a player who has paid can race without a connection. Who sells it: PlayShop, or
 * in the test app a pretend one that takes no money (src/debug). Everything here runs on the app's main thread, except
 * the game asking for the state.
 */
abstract class Shop {
    /** the one thing for sale, by the name it has in the Play Console */
    static final String PRODUCT = "full_game";
    /** ShopState.note in src/platform/types.ts */
    static final String QUIET = "", BUSY = "busy", OFFLINE = "offline", FAILED = "failed", NOTHING = "nothing";

    final Activity activity;
    private final SharedPreferences memory;
    private final Runnable news;
    private boolean owned, pending;
    private String price = "", note = QUIET;
    private volatile String state;

    /** `news`: tell the game that the state has changed */
    Shop(Activity activity, Runnable news) {
        this.activity = activity;
        this.news = news;
        memory = activity.getSharedPreferences("shop", Context.MODE_PRIVATE);
        owned = memory.getBoolean("owned", false);
        state = written();
    }

    /** The app has come to the front: see what this account owns (bought on another phone, paid by now, refunded) and what
     *  it costs today. `asked`: the player wants to know, so say how it went; otherwise only good news and refunds count. */
    abstract void look(boolean asked);
    abstract void buy();
    void close() {}

    final boolean owned() { return owned; }

    /** the seller's answer. Never called when it could not be asked: what the phone remembers stands until then */
    final void owns(boolean bought, boolean waiting) {
        if (bought != owned) memory.edit().putBoolean("owned", bought).apply();
        owned = bought;
        pending = waiting && !bought;
        if (owned || pending) note = QUIET;
        tell();
    }
    final void costs(String now) { price = now; tell(); }
    final void say(String now) { note = now; tell(); }
    /** done with whatever it was at, with nothing to add */
    final void rest() { if (note.equals(BUSY)) say(QUIET); }

    private void tell() {
        String now = written();
        if (now.equals(state)) return;
        state = now;
        news.run();
    }
    private String written() {
        try {
            return new JSONObject().put("owned", owned).put("pending", pending).put("price", price).put("note", note).toString();
        } catch (JSONException e) {
            throw new IllegalStateException(e); // only for a number that isn't one
        }
    }

    final class Bridge {
        @JavascriptInterface
        public String state() {
            return state;
        }
        @JavascriptInterface
        public void buy() {
            activity.runOnUiThread(Shop.this::buy);
        }
        @JavascriptInterface
        public void restore() {
            activity.runOnUiThread(() -> look(true));
        }
    }
}
