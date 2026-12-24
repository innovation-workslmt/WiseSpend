package com.wisespend.finance;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Native system-chrome & privacy screen controller.
 *
 * Android 15 targets are edge-to-edge, so the status bar and navigation
 * gesture area are transparent and reflect the window background and icon
 * polarity. Also exposes FLAG_SECURE toggling so sensitive financial screens
 * are hidden in the OS app switcher and blocked from screenshots when App Lock
 * is enabled.
 */
@CapacitorPlugin(name = "Chrome")
public class ChromePlugin extends Plugin {

    @PluginMethod
    public void setBackground(PluginCall call) {
        String hex = call.getString("color", "#101311");
        Boolean lightIcons = call.getBoolean("lightIcons", null);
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
            View decor = window.getDecorView();
            decor.setBackgroundColor(color);
            if (lightIcons != null) {
                // lightIcons=true means light (white) glyphs for dark backgrounds;
                // WindowInsetsControllerCompat uses "AppearanceLight*Bars" = DARK icons.
                boolean darkIcons = !lightIcons;
                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(darkIcons);
                    controller.setAppearanceLightNavigationBars(darkIcons);
                }
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void setSecure(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("no-activity");
            return;
        }
        activity.runOnUiThread(() -> {
            Window window = activity.getWindow();
            if (enabled) {
                window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
            call.resolve();
        });
    }
}
