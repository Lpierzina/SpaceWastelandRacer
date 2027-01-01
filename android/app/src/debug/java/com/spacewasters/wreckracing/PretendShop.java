package com.spacewasters.wreckracing;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

/**
 * A pretend shop, only in the test app: it asks how the purchase should go instead of taking money, so every way it can go
 * can be tried before (and after) the real one opens. The store's version is built without this file.
 */
final class PretendShop extends Shop {
    private static final String[] WAYS = {"Buy it (nothing is charged)", "Pay later: goes through in 20 seconds", "Have the payment refused", "Have no connection to Google Play"};
    private static final long LATER = 20_000, THINKING = 700;

    private final Handler main = new Handler(Looper.getMainLooper());
    /** what the pretend Google account has bought: apart from what the app remembers, as with the real one */
    private final SharedPreferences account;
    private AlertDialog open;

    PretendShop(Activity activity, Runnable news) {
        super(activity, news);
        account = account(activity);
    }
    static SharedPreferences account(Context c) {
        return c.getSharedPreferences("pretend-google", Context.MODE_PRIVATE);
    }

    @Override
    void look(boolean asked) {
        costs("$4.99");
        if (asked) say(BUSY);
        main.postDelayed(() -> {
            long paid = account.getLong("paid", 0), now = System.currentTimeMillis();
            boolean bought = paid > 0 && now >= paid, waiting = paid > now;
            owns(bought, waiting);
            if (waiting) main.postDelayed(() -> look(false), paid - now + 200);
            if (asked && !bought && !waiting) say(NOTHING);
        }, THINKING);
    }

    @Override
    void buy() {
        if (open != null && open.isShowing()) return;
        say(BUSY);
        open = new AlertDialog.Builder(activity, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("Test app: pretend purchase")
            .setItems(WAYS, (d, way) -> {
                if (way < 2) {
                    account.edit().putLong("paid", System.currentTimeMillis() + (way == 0 ? 0 : LATER)).apply();
                    look(false);
                } else {
                    say(way == 2 ? FAILED : OFFLINE);
                }
            })
            .setNegativeButton("Cancel", (d, w) -> say(QUIET))
            .setOnCancelListener(d -> say(QUIET))
            .show();
    }

    @Override
    void close() {
        main.removeCallbacksAndMessages(null);
        if (open != null) open.dismiss();
    }
}
