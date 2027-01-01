package com.spacewasters.wreckracing;

import android.app.Activity;
import android.os.Bundle;
import android.widget.Toast;

/** Hold a finger on the test app's icon › Refund: takes the pretend purchase back, to try the unlock again. */
public final class PretendRefund extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        PretendShop.account(this).edit().clear().apply();
        Toast.makeText(this, R.string.refunded, Toast.LENGTH_LONG).show();
        finish();
    }
}
