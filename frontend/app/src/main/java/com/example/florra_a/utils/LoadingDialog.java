package com.example.florra_a.utils;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.TextView;

import com.example.florra_a.R;

/**
 * Modern, lifecycle-safe replacement for deprecated android.app.ProgressDialog.
 */
public class LoadingDialog {

    private final Context context;
    private final AlertDialog dialog;
    private final TextView tvMessage;

    public LoadingDialog(Context context) {
        this.context = context;
        View view = LayoutInflater.from(context).inflate(R.layout.dialog_loading, null);
        tvMessage = view.findViewById(R.id.tvLoadingMessage);

        dialog = new AlertDialog.Builder(context)
                .setView(view)
                .setCancelable(false)
                .create();

        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawable(new ColorDrawable(Color.WHITE));
        }
    }

    public void setMessage(String message) {
        if (tvMessage != null && message != null) {
            tvMessage.setText(message);
        }
    }

    public void setCancelable(boolean cancelable) {
        dialog.setCancelable(cancelable);
    }

    public boolean isShowing() {
        return dialog.isShowing();
    }

    public void show() {
        if (context instanceof Activity) {
            Activity activity = (Activity) context;
            if (activity.isFinishing() || activity.isDestroyed()) {
                return;
            }
        }
        try {
            if (!dialog.isShowing()) {
                dialog.show();
            }
        } catch (Exception ignored) {
            // Avoid BadTokenException if window is already gone
        }
    }

    public void dismiss() {
        try {
            if (dialog.isShowing()) {
                dialog.dismiss();
            }
        } catch (Exception ignored) {
            // Avoid IllegalArgumentException if activity already detached
        }
    }
}
