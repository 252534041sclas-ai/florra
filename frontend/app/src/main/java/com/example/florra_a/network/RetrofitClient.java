package com.example.florra_a.network;

import android.app.AlertDialog;
import android.content.Context;
import android.text.InputType;
import android.widget.EditText;
import android.widget.Toast;

import com.example.florra_a.BuildConfig;
import com.example.florra_a.utils.SharedPrefManager;

import retrofit2.Retrofit;
import retrofit2.converter.gson.GsonConverterFactory;

public class RetrofitClient {

    public static final String DEFAULT_BASE_URL = BuildConfig.DEFAULT_BASE_URL;

    // Kept non-final so existing activities/adapters reading RetrofitClient.BASE_URL stay compatible
    public static String BASE_URL = DEFAULT_BASE_URL;

    private static Retrofit retrofit = null;
    private static Context context;

    public static void init(Context ctx) {
        context = ctx.getApplicationContext();
        String savedUrl = SharedPrefManager.getInstance(context).getServerUrl();
        if (savedUrl != null && !savedUrl.trim().isEmpty()) {
            BASE_URL = normalizeUrl(savedUrl);
        } else {
            BASE_URL = normalizeUrl(DEFAULT_BASE_URL);
        }
        retrofit = null; // Force rebuild with new context/url
    }

    public static String normalizeUrl(String rawUrl) {
        String url = rawUrl == null ? "" : rawUrl.trim();
        if (url.isEmpty()) {
            return DEFAULT_BASE_URL;
        }
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            url = "http://" + url;
        }
        if (!url.endsWith("/")) {
            url = url + "/";
        }
        return url;
    }

    public static void setBaseUrl(Context ctx, String rawUrl) {
        String normalized = normalizeUrl(rawUrl);
        context = ctx.getApplicationContext();
        SharedPrefManager.getInstance(context).setServerUrl(normalized);
        BASE_URL = normalized;
        retrofit = null; // Force rebuild on next request
    }

    public static void resetBaseUrl(Context ctx) {
        context = ctx.getApplicationContext();
        SharedPrefManager.getInstance(context).clearServerUrl();
        BASE_URL = normalizeUrl(DEFAULT_BASE_URL);
        retrofit = null;
    }

    public static void showServerUrlDialog(Context uiContext) {
        final EditText input = new EditText(uiContext);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("http://192.168.x.x:8001/");
        input.setText(BASE_URL);
        input.setSelection(input.getText().length());

        int pad = (int) (20 * uiContext.getResources().getDisplayMetrics().density);
        android.widget.FrameLayout container = new android.widget.FrameLayout(uiContext);
        container.setPadding(pad, pad / 2, pad, 0);
        container.addView(input);

        new AlertDialog.Builder(uiContext)
                .setTitle("Server URL")
                .setMessage("Change the backend IP/URL without rebuilding the app.")
                .setView(container)
                .setPositiveButton("Save", (dialog, which) -> {
                    String entered = input.getText().toString().trim();
                    if (entered.isEmpty()) {
                        Toast.makeText(uiContext, "Server URL cannot be empty", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    setBaseUrl(uiContext, entered);
                    Toast.makeText(uiContext, "Server updated: " + BASE_URL, Toast.LENGTH_SHORT).show();
                })
                .setNeutralButton("Reset Default", (dialog, which) -> {
                    resetBaseUrl(uiContext);
                    Toast.makeText(uiContext, "Reset to: " + BASE_URL, Toast.LENGTH_SHORT).show();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    public static ApiService getApiService() {
        if (retrofit == null) {
            okhttp3.logging.HttpLoggingInterceptor logging = new okhttp3.logging.HttpLoggingInterceptor();
            logging.setLevel(BuildConfig.DEBUG
                    ? okhttp3.logging.HttpLoggingInterceptor.Level.BODY
                    : okhttp3.logging.HttpLoggingInterceptor.Level.NONE);

            okhttp3.OkHttpClient.Builder clientBuilder = new okhttp3.OkHttpClient.Builder()
                    .addInterceptor(logging)
                    .connectTimeout(120, java.util.concurrent.TimeUnit.SECONDS)
                    .readTimeout(120, java.util.concurrent.TimeUnit.SECONDS)
                    .writeTimeout(120, java.util.concurrent.TimeUnit.SECONDS);

            if (context != null) {
                clientBuilder.addInterceptor(new AuthInterceptor(context));
            }

            retrofit = new Retrofit.Builder()
                    .baseUrl(BASE_URL)
                    .addConverterFactory(GsonConverterFactory.create())
                    .client(clientBuilder.build())
                    .build();
        }
        return retrofit.create(ApiService.class);
    }
}
