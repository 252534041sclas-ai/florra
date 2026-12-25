package com.example.florra_a.utils;

import android.content.Context;
import android.content.SharedPreferences;

public class SharedPrefManager {

    private static final String PREF_NAME = "user_prefs";
    private static final String KEY_IS_LOGGED_IN = "is_logged_in";
    private static final String KEY_USER_TYPE = "user_type";
    private static final String KEY_EMAIL = "email";
    private static final String KEY_FULL_NAME = "full_name";
    private static final String KEY_TOKEN = "auth_token";
    private static final String KEY_PROFILE_IMAGE = "profile_image";
    private static final String KEY_ROLE = "role";
    private static final String KEY_CAN_ACCESS_BILLING = "can_access_billing";
    private static final String KEY_CAN_ACCESS_REPORTS = "can_access_reports";
    private static final String KEY_CAN_ACCESS_PREDICTIONS = "can_access_predictions";
    private static final String KEY_SERVER_URL = "server_base_url";

    private static SharedPrefManager instance;
    private final SharedPreferences sharedPreferences;

    private SharedPrefManager(Context context) {
        sharedPreferences = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public static synchronized SharedPrefManager getInstance(Context context) {
        if (instance == null) {
            instance = new SharedPrefManager(context.getApplicationContext());
        }
        return instance;
    }

    public boolean saveUser(String email, String fullName, String token, boolean isAdmin, String profileImage) {
        return saveUser(email, fullName, token, isAdmin, isAdmin ? "admin" : "customer", profileImage);
    }

    public boolean saveUser(String email, String fullName, String token, boolean isAdmin, String role, String profileImage) {
        return saveUser(email, fullName, token, isAdmin, role, profileImage, false, false, false);
    }

    public boolean saveUser(String email, String fullName, String token, boolean isAdmin, String role, String profileImage, boolean canAccessBilling, boolean canAccessReports) {
        return saveUser(email, fullName, token, isAdmin, role, profileImage, canAccessBilling, canAccessReports, false);
    }

    public boolean saveUser(String email, String fullName, String token, boolean isAdmin, String role, String profileImage, boolean canAccessBilling, boolean canAccessReports, boolean canAccessPredictions) {
        return sharedPreferences.edit()
                .putBoolean(KEY_IS_LOGGED_IN, true)
                .putString(KEY_USER_TYPE, isAdmin ? "admin" : "customer")
                .putString(KEY_EMAIL, email)
                .putString(KEY_FULL_NAME, fullName != null ? fullName : (isAdmin ? "Admin User" : "Customer User"))
                .putString(KEY_TOKEN, token)
                .putString(KEY_ROLE, role != null ? role : (isAdmin ? "admin" : "customer"))
                .putString(KEY_PROFILE_IMAGE, profileImage)
                .putBoolean(KEY_CAN_ACCESS_BILLING, canAccessBilling)
                .putBoolean(KEY_CAN_ACCESS_REPORTS, canAccessReports)
                .putBoolean(KEY_CAN_ACCESS_PREDICTIONS, canAccessPredictions)
                .commit();
    }

    public boolean canAccessBilling() {
        return sharedPreferences.getBoolean(KEY_CAN_ACCESS_BILLING, false);
    }

    public boolean canAccessReports() {
        return sharedPreferences.getBoolean(KEY_CAN_ACCESS_REPORTS, false);
    }

    public boolean canAccessPredictions() {
        return sharedPreferences.getBoolean(KEY_CAN_ACCESS_PREDICTIONS, false);
    }

    public boolean isLoggedIn() {
        return sharedPreferences.getBoolean(KEY_IS_LOGGED_IN, false);
    }

    public String getUserType() {
        return sharedPreferences.getString(KEY_USER_TYPE, "");
    }

    public boolean isAdmin() {
        return "admin".equals(getUserType());
    }

    public String getRole() {
        return sharedPreferences.getString(KEY_ROLE, "admin");
    }

    public String getEmail() {
        return sharedPreferences.getString(KEY_EMAIL, "");
    }

    public String getFullName() {
        return sharedPreferences.getString(KEY_FULL_NAME, "User");
    }

    public String getToken() {
        return sharedPreferences.getString(KEY_TOKEN, "");
    }

    public String getProfileImage() {
        return sharedPreferences.getString(KEY_PROFILE_IMAGE, null);
    }

    public void saveProfileImage(String url) {
        sharedPreferences.edit().putString(KEY_PROFILE_IMAGE, url).apply();
    }

    public String getServerUrl() {
        return sharedPreferences.getString(KEY_SERVER_URL, null);
    }

    public void setServerUrl(String url) {
        sharedPreferences.edit().putString(KEY_SERVER_URL, url).apply();
    }

    public void clearServerUrl() {
        sharedPreferences.edit().remove(KEY_SERVER_URL).apply();
    }

    public void logout() {
        String savedServerUrl = getServerUrl();
        SharedPreferences.Editor editor = sharedPreferences.edit().clear();
        if (savedServerUrl != null && !savedServerUrl.isEmpty()) {
            editor.putString(KEY_SERVER_URL, savedServerUrl);
        }
        editor.commit();
    }
}
