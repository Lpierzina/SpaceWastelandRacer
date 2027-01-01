package com.spacewasters.wreckracing;

import android.app.Activity;

/** who sells the full game: nobody, in the test app. Google only sells in the app it knows from the store */
final class Shops {
    private Shops() {}
    static Shop open(Activity activity, Runnable news) {
        return new PretendShop(activity, news);
    }
}
