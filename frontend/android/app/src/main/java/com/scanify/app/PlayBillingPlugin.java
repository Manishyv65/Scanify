package com.scanify.app;

import android.util.Log;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONException;

/**
 * Wraps the Google Play Billing Library (v7) directly — no third-party
 * purchase-management service. Handles product lookup, launching the
 * purchase sheet, and restoring/resuming existing purchases. Purchase
 * *verification and acknowledgement* happen server-side (see
 * backend/src/services/subscriptionService.js) — this plugin's job is only
 * to talk to Play and hand a raw purchase token back to JS, which submits
 * it to the backend's /api/subscription/verify-purchase endpoint.
 *
 * NOTE: written carefully against the Billing Library v7 API surface from
 * documentation/training knowledge, but has NOT been compiled — there is no
 * Android SDK/Gradle environment available where this was written. Verify
 * it builds cleanly in Android Studio and adjust any API surface mismatches
 * Gradle/the compiler flags (Google occasionally makes minor signature
 * tweaks between Billing Library patch versions).
 */
@CapacitorPlugin(name = "PlayBilling")
public class PlayBillingPlugin extends Plugin implements PurchasesUpdatedListener {
  private static final String TAG = "PlayBillingPlugin";

  private BillingClient billingClient;
  private volatile boolean isConnected = false;
  private int reconnectAttempts = 0;

  // Most recently queried ProductDetails, keyed by productId — refreshed on
  // every queryProducts() call and re-checked (re-queried if missing/stale)
  // right before launching a purchase, per Google's guidance to keep offer
  // tokens fresh.
  private final Map<String, ProductDetails> productDetailsCache = new ConcurrentHashMap<>();

  // The PluginCall for an in-flight purchase() invocation, resolved/rejected
  // from onPurchasesUpdated(). Saved via the bridge so it survives Activity
  // recreation while the Play purchase sheet is shown on top of the app.
  private String pendingPurchaseCallId = null;

  @Override
  public void load() {
    super.load();
    billingClient = BillingClient.newBuilder(getContext())
      .setListener(this)
      .enablePendingPurchases(PendingPurchasesParams.newBuilder().build())
      .build();
    startConnection();
  }

  private void startConnection() {
    billingClient.startConnection(new BillingClientStateListener() {
      @Override
      public void onBillingSetupFinished(BillingResult billingResult) {
        isConnected = billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK;
        reconnectAttempts = 0;
        if (!isConnected) {
          Log.w(TAG, "Billing setup finished with error: " + billingResult.getDebugMessage());
        }
      }

      @Override
      public void onBillingServiceDisconnected() {
        isConnected = false;
        // Standard Google-recommended pattern: retry with capped backoff
        // instead of leaving the connection dead until the next app launch.
        reconnectAttempts++;
        long delayMs = Math.min(1000L * (1L << Math.min(reconnectAttempts, 5)), 30000L);
        getBridge()
          .getWebView()
          .postDelayed(
            () -> {
              if (!isConnected) startConnection();
            },
            delayMs
          );
      }
    });
  }

  private void ensureConnected(Runnable onReady, PluginCall failCall) {
    if (isConnected) {
      onReady.run();
      return;
    }
    billingClient.startConnection(new BillingClientStateListener() {
      @Override
      public void onBillingSetupFinished(BillingResult billingResult) {
        if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
          isConnected = true;
          onReady.run();
        } else if (failCall != null) {
          failCall.reject("Could not connect to Google Play: " + billingResult.getDebugMessage());
        }
      }

      @Override
      public void onBillingServiceDisconnected() {
        isConnected = false;
      }
    });
  }

  @PluginMethod
  public void queryProducts(PluginCall call) {
    JSArray productIds = call.getArray("productIds");
    if (productIds == null || productIds.length() == 0) {
      call.reject("productIds is required.");
      return;
    }

    ensureConnected(() -> doQueryProducts(call, productIds), call);
  }

  private void doQueryProducts(PluginCall call, JSArray productIdsArray) {
    List<QueryProductDetailsParams.Product> products = new ArrayList<>();
    try {
      for (int i = 0; i < productIdsArray.length(); i++) {
        String productId = productIdsArray.getString(i);
        products.add(
          QueryProductDetailsParams.Product.newBuilder()
            .setProductId(productId)
            .setProductType(BillingClient.ProductType.SUBS)
            .build()
        );
      }
    } catch (JSONException e) {
      call.reject("Invalid productIds.", e);
      return;
    }

    QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder().setProductList(products).build();

    billingClient.queryProductDetailsAsync(
      params,
      (billingResult, queryProductDetailsResult) -> {
        if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
          call.reject("Failed to load products: " + billingResult.getDebugMessage());
          return;
        }

        List<ProductDetails> productDetailsList = queryProductDetailsResult.getProductDetailsList();
        JSArray resultArray = new JSArray();
        for (ProductDetails details : productDetailsList) {
          productDetailsCache.put(details.getProductId(), details);
          resultArray.put(productDetailsToJson(details));
        }

        JSObject result = new JSObject();
        result.put("products", resultArray);
        call.resolve(result);
      }
    );
  }

  private JSObject productDetailsToJson(ProductDetails details) {
    JSObject obj = new JSObject();
    obj.put("productId", details.getProductId());
    obj.put("title", details.getTitle());

    JSArray offers = new JSArray();
    List<ProductDetails.SubscriptionOfferDetails> offerDetailsList = details.getSubscriptionOfferDetails();
    if (offerDetailsList != null) {
      for (ProductDetails.SubscriptionOfferDetails offer : offerDetailsList) {
        JSObject offerObj = new JSObject();
        offerObj.put("basePlanId", offer.getBasePlanId());
        offerObj.put("offerToken", offer.getOfferToken());

        List<ProductDetails.PricingPhase> phases = offer.getPricingPhases().getPricingPhaseList();
        if (!phases.isEmpty()) {
          // First recurring phase is the base plan's regular price (later
          // phases, if any, are intro/trial offers on top of it).
          ProductDetails.PricingPhase phase = phases.get(phases.size() - 1);
          offerObj.put("formattedPrice", phase.getFormattedPrice());
          offerObj.put("priceAmountMicros", phase.getPriceAmountMicros());
          offerObj.put("priceCurrencyCode", phase.getPriceCurrencyCode());
        }
        offers.put(offerObj);
      }
    }
    obj.put("offers", offers);
    return obj;
  }

  @PluginMethod
  public void purchase(PluginCall call) {
    String productId = call.getString("productId");
    String basePlanId = call.getString("basePlanId");
    String obfuscatedAccountId = call.getString("obfuscatedAccountId");

    if (productId == null || basePlanId == null || obfuscatedAccountId == null) {
      call.reject("productId, basePlanId, and obfuscatedAccountId are all required.");
      return;
    }

    if (pendingPurchaseCallId != null) {
      call.reject("A purchase is already in progress.");
      return;
    }

    call.setKeepAlive(true);
    pendingPurchaseCallId = call.getCallbackId();
    bridge.saveCall(call);

    ensureConnected(() -> launchPurchaseFlow(productId, basePlanId, obfuscatedAccountId), call);
  }

  private void launchPurchaseFlow(String productId, String basePlanId, String obfuscatedAccountId) {
    // Re-query fresh (Google's guidance: offer tokens can go stale) rather
    // than trusting a possibly-old cache entry.
    List<QueryProductDetailsParams.Product> products = new ArrayList<>();
    products.add(
      QueryProductDetailsParams.Product.newBuilder().setProductId(productId).setProductType(BillingClient.ProductType.SUBS).build()
    );
    QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder().setProductList(products).build();

    billingClient.queryProductDetailsAsync(
      params,
      (billingResult, queryProductDetailsResult) -> {
        PluginCall call = bridge.getSavedCall(pendingPurchaseCallId);
        if (call == null) return;

        if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
          failPendingPurchase("Failed to load product for purchase: " + billingResult.getDebugMessage());
          return;
        }

        List<ProductDetails> list = queryProductDetailsResult.getProductDetailsList();
        ProductDetails details = list.isEmpty() ? null : list.get(0);
        if (details == null) {
          failPendingPurchase("Product not found: " + productId);
          return;
        }
        productDetailsCache.put(details.getProductId(), details);

        String offerToken = null;
        List<ProductDetails.SubscriptionOfferDetails> offerDetailsList = details.getSubscriptionOfferDetails();
        if (offerDetailsList != null) {
          for (ProductDetails.SubscriptionOfferDetails offer : offerDetailsList) {
            if (basePlanId.equals(offer.getBasePlanId())) {
              offerToken = offer.getOfferToken();
              break;
            }
          }
        }
        if (offerToken == null) {
          failPendingPurchase("No matching base plan '" + basePlanId + "' for product '" + productId + "'.");
          return;
        }

        BillingFlowParams.ProductDetailsParams productDetailsParams = BillingFlowParams.ProductDetailsParams.newBuilder()
          .setProductDetails(details)
          .setOfferToken(offerToken)
          .build();

        BillingFlowParams billingFlowParams = BillingFlowParams.newBuilder()
          .setProductDetailsParamsList(List.of(productDetailsParams))
          .setObfuscatedAccountId(obfuscatedAccountId)
          .build();

        BillingResult launchResult = billingClient.launchBillingFlow(getActivity(), billingFlowParams);
        if (launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
          failPendingPurchase("Could not open the purchase sheet: " + launchResult.getDebugMessage());
        }
        // On success, onPurchasesUpdated() will fire asynchronously and
        // resolve/reject the saved call.
      }
    );
  }

  private void failPendingPurchase(String message) {
    PluginCall call = bridge.getSavedCall(pendingPurchaseCallId);
    if (call != null) {
      call.reject(message);
      bridge.releaseCall(call);
    }
    pendingPurchaseCallId = null;
  }

  @Override
  public void onPurchasesUpdated(BillingResult billingResult, List<Purchase> purchases) {
    PluginCall call = pendingPurchaseCallId != null ? bridge.getSavedCall(pendingPurchaseCallId) : null;

    if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null && !purchases.isEmpty()) {
      Purchase purchase = purchases.get(0);
      JSObject result = purchaseToJson(purchase);
      if (call != null) {
        call.resolve(result);
        bridge.releaseCall(call);
      } else {
        // Not in response to an explicit purchase() call (e.g. a purchase
        // completed via a Play Store surface outside the app) — surface it
        // as an event so JS can still react and verify it.
        notifyListeners("purchaseUpdate", result);
      }
    } else if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED) {
      if (call != null) {
        call.reject("Purchase canceled.", "USER_CANCELED");
        bridge.releaseCall(call);
      }
    } else {
      String message = "Purchase failed: " + billingResult.getDebugMessage();
      if (call != null) {
        call.reject(message, String.valueOf(billingResult.getResponseCode()));
        bridge.releaseCall(call);
      } else {
        Log.w(TAG, message);
      }
    }

    pendingPurchaseCallId = null;
  }

  private JSObject purchaseToJson(Purchase purchase) {
    JSObject obj = new JSObject();
    obj.put("purchaseToken", purchase.getPurchaseToken());
    obj.put("orderId", purchase.getOrderId());
    List<String> productIds = purchase.getProducts();
    obj.put("productId", productIds.isEmpty() ? null : productIds.get(0));

    String state;
    switch (purchase.getPurchaseState()) {
      case Purchase.PurchaseState.PURCHASED:
        state = "purchased";
        break;
      case Purchase.PurchaseState.PENDING:
        state = "pending";
        break;
      default:
        state = "unspecified";
    }
    obj.put("purchaseState", state);
    return obj;
  }

  /**
   * Returns existing purchases known to Play for this device/account —
   * used on app start to detect a purchase made on another device (restore)
   * or one that never finished being verified/acknowledged (e.g. the app
   * was killed mid-flow) so JS can resubmit it to the backend.
   */
  @PluginMethod
  public void queryPurchases(PluginCall call) {
    ensureConnected(() -> doQueryPurchases(call), call);
  }

  private void doQueryPurchases(PluginCall call) {
    QueryPurchasesParams params = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build();

    billingClient.queryPurchasesAsync(
      params,
      (billingResult, purchases) -> {
        if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
          call.reject("Failed to query purchases: " + billingResult.getDebugMessage());
          return;
        }
        JSArray array = new JSArray();
        for (Purchase purchase : purchases) {
          array.put(purchaseToJson(purchase));
        }
        JSObject result = new JSObject();
        result.put("purchases", array);
        call.resolve(result);
      }
    );
  }

  @Override
  protected void handleOnDestroy() {
    super.handleOnDestroy();
    if (billingClient != null && billingClient.isReady()) {
      billingClient.endConnection();
    }
  }
}
