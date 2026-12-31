package com.spacewasters.wreckracing;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClient.BillingResponseCode;
import com.android.billingclient.api.BillingClient.ProductType;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.android.billingclient.api.UnfetchedProduct;
import java.util.ArrayList;
import java.util.List;
import java.util.function.BiConsumer;
import java.util.function.IntConsumer;

/** Google Play sells the full game: https://developer.android.com/google/play/billing/integrate */
final class PlayShop extends Shop {
    private static final String TAG = "SpaceWasters";
    /** as long as a player waits for Google Play to answer before hearing that it can't be reached */
    private static final long PATIENCE = 20_000;

    private final BillingClient google;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable late = this::giveUp;
    /** what to do once connected */
    private final List<IntConsumer> queue = new ArrayList<>();
    /** counts what the player asks for: an answer to anything but the latest comes too late to act on */
    private int turn;
    /** Google's payment sheet is up */
    private boolean sheet;

    PlayShop(Activity activity, Runnable news) {
        super(activity, news);
        google = BillingClient.newBuilder(activity)
            .setListener((result, purchases) -> main.post(() -> sheetClosed(result.getResponseCode(), purchases)))
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build();
    }

    @Override
    void look(boolean asked) {
        int mine = asked ? ask() : 0;
        connected(code -> {
            if (code != BillingResponseCode.OK) {
                if (asked) answer(mine, OFFLINE);
                return;
            }
            google.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(ProductType.INAPP).build(), (result, purchases) -> main.post(() -> {
                // no answer is not "no purchase": the phone's own memory stands
                if (result.getResponseCode() != BillingResponseCode.OK) {
                    if (asked) answer(mine, OFFLINE);
                    return;
                }
                take(purchases, true);
                if (asked) answer(mine, owned() || paying(purchases) ? QUIET : NOTHING);
                else if (sheet) sheetGone(); // the player is back from it, whatever became of it
            }));
            if (!owned()) details((status, product) -> { if (product != null) costs(offer(product).getFormattedPrice()); });
        });
    }

    @Override
    void buy() {
        int mine = ask();
        // Google wants the product asked for afresh before each sale: an old answer can be refused
        connected(code -> {
            if (code != BillingResponseCode.OK) {
                answer(mine, OFFLINE);
                return;
            }
            details((status, product) -> {
                if (mine != turn) return; // the player has been told it can't be reached
                if (product == null) {
                    answer(mine, status == BillingResponseCode.OK ? FAILED : trouble(status));
                    return;
                }
                ProductDetails.OneTimePurchaseOfferDetails offer = offer(product);
                costs(offer.getFormattedPrice());
                BillingFlowParams.ProductDetailsParams.Builder item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product);
                if (offer.getOfferToken() != null && !offer.getOfferToken().isEmpty()) item.setOfferToken(offer.getOfferToken());
                main.removeCallbacks(late); // from here the player takes as long as they like
                int opened = google.launchBillingFlow(activity, BillingFlowParams.newBuilder().setProductDetailsParamsList(List.of(item.build())).build()).getResponseCode();
                if (opened == BillingResponseCode.OK) sheet = true;
                else sheetClosed(opened, null);
            });
        });
    }

    @Override
    void close() {
        main.removeCallbacksAndMessages(null);
        google.endConnection();
    }

    /** Google's payment sheet is done, or a payment that took its time has gone through */
    private void sheetClosed(int code, List<Purchase> purchases) {
        if (code == BillingResponseCode.OK && purchases != null) {
            take(purchases, false);
            sheetGone();
        } else if (code == BillingResponseCode.ITEM_ALREADY_OWNED) {
            sheet = false;
            look(true);
        } else {
            sheet = false;
            answer(turn, trouble(code));
        }
    }
    private void sheetGone() {
        sheet = false;
        rest();
    }

    /** `all`: these are the account's every purchase, so if the full game isn't among them it isn't owned (any more) */
    private void take(List<Purchase> purchases, boolean all) {
        boolean bought = false;
        for (Purchase p : purchases) {
            if (!ours(p) || p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
            bought = true;
            // Google gives the money back after three days unless the app says it has handed over what was bought. If this
            // fails, the next look() finds the purchase still open and says so again
            if (!p.isAcknowledged()) {
                google.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(),
                    result -> log("acknowledged", result));
            }
        }
        if (all || bought || paying(purchases)) owns(bought || (!all && owned()), paying(purchases));
    }
    private static boolean paying(List<Purchase> purchases) {
        for (Purchase p : purchases) if (ours(p) && p.getPurchaseState() == Purchase.PurchaseState.PENDING) return true;
        return false;
    }
    private static boolean ours(Purchase p) {
        return p.getProducts().contains(PRODUCT);
    }

    /** the full game as it is on sale today: Google's answer and the product (null: not to be had) */
    private void details(BiConsumer<Integer, ProductDetails> then) {
        google.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(List.of(
            QueryProductDetailsParams.Product.newBuilder().setProductId(PRODUCT).setProductType(ProductType.INAPP).build())).build(), (result, found) -> main.post(() -> {
                ProductDetails product = null;
                if (result.getResponseCode() == BillingResponseCode.OK) {
                    for (ProductDetails p : found.getProductDetailsList()) if (p.getProductId().equals(PRODUCT) && offer(p) != null) product = p;
                    for (UnfetchedProduct p : found.getUnfetchedProductList()) Log.w(TAG, "shop: " + p.getProductId() + " is not for sale, status " + p.getStatusCode());
                } else {
                    log("product", result);
                }
                then.accept(result.getResponseCode(), product);
            }));
    }
    /** the best price going: a launch discount comes beside the ordinary offer */
    private static ProductDetails.OneTimePurchaseOfferDetails offer(ProductDetails p) {
        ProductDetails.OneTimePurchaseOfferDetails best = p.getOneTimePurchaseOfferDetails();
        List<ProductDetails.OneTimePurchaseOfferDetails> all = p.getOneTimePurchaseOfferDetailsList();
        if (all != null) for (ProductDetails.OneTimePurchaseOfferDetails o : all) if (best == null || o.getPriceAmountMicros() < best.getPriceAmountMicros()) best = o;
        return best;
    }

    /** `then` gets Google's answer to connecting. (The connection drops whenever the Play Store updates itself.) */
    private void connected(IntConsumer then) {
        if (google.isReady()) {
            then.accept(BillingResponseCode.OK);
            return;
        }
        queue.add(then);
        if (queue.size() > 1) return; // on its way
        google.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                main.post(() -> {
                    if (result.getResponseCode() != BillingResponseCode.OK) log("connection", result);
                    List<IntConsumer> all = new ArrayList<>(queue);
                    queue.clear();
                    for (IntConsumer c : all) c.accept(result.getResponseCode());
                });
            }
            @Override
            public void onBillingServiceDisconnected() { /* the next connected() opens it again */ }
        });
    }

    private int ask() {
        say(BUSY);
        main.removeCallbacks(late);
        main.postDelayed(late, PATIENCE);
        return ++turn;
    }
    private void answer(int to, String note) {
        if (to != turn) return;
        main.removeCallbacks(late);
        say(note);
    }
    private void giveUp() {
        turn++;
        queue.clear(); // the next try connects anew instead of waiting behind this one
        say(OFFLINE);
    }
    private static String trouble(int code) {
        switch (code) {
            case BillingResponseCode.USER_CANCELED:
                return QUIET;
            case BillingResponseCode.SERVICE_DISCONNECTED:
            case BillingResponseCode.SERVICE_UNAVAILABLE:
            case BillingResponseCode.BILLING_UNAVAILABLE:
            case BillingResponseCode.NETWORK_ERROR:
                return OFFLINE;
            default:
                return FAILED;
        }
    }
    private static void log(String what, BillingResult r) {
        Log.i(TAG, "shop: " + what + ": " + r.getResponseCode() + " " + r.getDebugMessage());
    }
}
