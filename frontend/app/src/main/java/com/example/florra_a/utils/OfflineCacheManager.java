package com.example.florra_a.utils;

import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.os.Build;

import com.example.florra_a.models.Product;
import com.google.gson.Gson;
import com.google.gson.reflect.TypeToken;

import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.List;

/**
 * Lightweight offline cache & retry UI helper using SharedPreferences + Gson.
 * Keeps cached catalog products available when the device is offline or the backend is unreachable.
 */
public class OfflineCacheManager {

    private static final String PREF_NAME = "florra_offline_cache";
    private static final String KEY_CATALOG_JSON = "cached_catalog_json";
    private static final String KEY_CATALOG_UPDATED_AT = "cached_catalog_updated_at";

    private static final Gson GSON = new Gson();
    private static final Type PRODUCT_LIST_TYPE = new TypeToken<List<Product>>() {}.getType();

    private OfflineCacheManager() {}

    private static SharedPreferences getPrefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public static void saveCatalog(Context context, List<Product> products) {
        if (context == null || products == null) return;
        try {
            String json = GSON.toJson(products);
            getPrefs(context).edit()
                    .putString(KEY_CATALOG_JSON, json)
                    .putLong(KEY_CATALOG_UPDATED_AT, System.currentTimeMillis())
                    .apply();
        } catch (Exception ignored) {
            // Avoid crashing if serialization fails for an unexpected field
        }
    }

    public static List<Product> getCatalog(Context context) {
        if (context == null) return new ArrayList<>();
        try {
            String json = getPrefs(context).getString(KEY_CATALOG_JSON, null);
            if (json == null || json.trim().isEmpty()) {
                return new ArrayList<>();
            }
            List<Product> items = GSON.fromJson(json, PRODUCT_LIST_TYPE);
            return items != null ? items : new ArrayList<>();
        } catch (Exception ignored) {
            return new ArrayList<>();
        }
    }

    public static boolean hasCatalog(Context context) {
        return !getCatalog(context).isEmpty();
    }

    public static long getCatalogUpdatedAt(Context context) {
        if (context == null) return 0L;
        return getPrefs(context).getLong(KEY_CATALOG_UPDATED_AT, 0L);
    }

    public static void clearCatalog(Context context) {
        if (context == null) return;
        getPrefs(context).edit()
                .remove(KEY_CATALOG_JSON)
                .remove(KEY_CATALOG_UPDATED_AT)
                .apply();
    }

    public static boolean isNetworkAvailable(Context context) {
        if (context == null) return false;
        ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            NetworkCapabilities caps = cm.getNetworkCapabilities(cm.getActiveNetwork());
            return caps != null && (
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
            );
        }
        return cm.getActiveNetworkInfo() != null && cm.getActiveNetworkInfo().isConnected();
    }

    public static void showRetryDialog(Context uiContext, String title, String message, Runnable onRetry) {
        if (uiContext == null) return;
        try {
            new AlertDialog.Builder(uiContext)
                    .setTitle(title != null ? title : "Connection Error")
                    .setMessage(message != null ? message : "Unable to reach the server. Please check your internet connection and try again.")
                    .setPositiveButton("Retry", (dialog, which) -> {
                        if (onRetry != null) onRetry.run();
                    })
                    .setNegativeButton("Cancel", null)
                    .show();
        } catch (Exception ignored) {
            // Activity may already be finishing
        }
    }
}
