package com.spacewasters.wreckracing;

import android.app.Activity;

/** who sells the full game: Google Play, in the version for the store */
final class Shops {
    private Shops() {}
    static Shop open(Activity activity, Runnable news) {
        return new PlayShop(activity, news);
    }
}
