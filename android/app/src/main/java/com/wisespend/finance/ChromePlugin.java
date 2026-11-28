package com.wisespend.finance;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.Window;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Paints the strip the system bars sit on.
 *
 * Android 15 targets are edge-to-edge, so the status bar and the navigation
 * gesture area are transparent and show whatever the window paints behind
 * them. Capacitor already keeps the WebView clear of those insets; this only
 * makes the visible strip match the app's current theme instead of staying
 * the dark colour the window started with.
 */
@CapacitorPlugin(name = "Chrome")
public class ChromePlugin extends Plugin {

    @PluginMethod
    public void setBackground(PluginCall call) {
        String hex = call.getString("color", "#08080A");
        final int color;
        try {
            color = Color.parseColor(hex);
        } catch (IllegalArgumentException e) {
            call.reject("Unsupported colour: " + hex);
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("no-activity");
            return;
        }
        activity.runOnUiThread(() -> {
            Window window = activity.getWindow();
            window.setBackgroundDrawable(new ColorDrawable(color));
            window.getDecorView().setBackgroundColor(color);
            call.resolve();
        });
    }
}
