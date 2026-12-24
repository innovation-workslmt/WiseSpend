package com.wisespend.finance;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Bridge between the mobile web layer and:
 *   1. Privacy-gated Android home-screen widget (`wisespend_widget_prefs`).
 *   2. Incoming launcher shortcut & widget deep-link actions (`ws_action`).
 *
 * When `showFigures` is false (default), all cached display strings are
 * cleared immediately from SharedPreferences so sensitive figures never remain
 * stored for widget rendering.
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    private static volatile String pendingAction = null;
    private static volatile WidgetBridgePlugin liveInstance = null;

    @Override
    public void load() {
        super.load();
        liveInstance = this;
        dispatchPendingIfReady();
    }

    @Override
    protected void handleOnDestroy() {
        if (liveInstance == this) {
            liveInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void setPendingAction(String action) {
        if (action == null || action.trim().isEmpty()) return;
        pendingAction = action.trim();
        dispatchPendingIfReady();
    }

    private static void dispatchPendingIfReady() {
        WidgetBridgePlugin instance = liveInstance;
        String action = pendingAction;
        if (instance == null || action == null) return;
        JSObject payload = new JSObject();
        payload.put("action", action);
        instance.notifyListeners("shortcutAction", payload, true);
    }

    @PluginMethod
    public void consumePendingAction(PluginCall call) {
        String action = pendingAction;
        pendingAction = null;
        JSObject out = new JSObject();
        out.put("action", action == null ? "" : action);
        call.resolve(out);
    }

    @PluginMethod
    public void getWidgetState(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(WiseSpendWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE);
        JSObject out = new JSObject();
        out.put("showFigures", prefs.getBoolean(WiseSpendWidgetProvider.KEY_SHOW_FIGURES, false));
        call.resolve(out);
    }

    @PluginMethod
    public void updateWidget(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(WiseSpendWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE);
        boolean showFigures = call.getBoolean("showFigures", false);

        SharedPreferences.Editor editor = prefs.edit();
        editor.putBoolean(WiseSpendWidgetProvider.KEY_SHOW_FIGURES, showFigures);

        if (showFigures) {
            editor.putString(WiseSpendWidgetProvider.KEY_BALANCE, call.getString("balanceText", ""));
            editor.putString(WiseSpendWidgetProvider.KEY_MONTH_SPEND, call.getString("monthSpendText", ""));
            editor.putString(WiseSpendWidgetProvider.KEY_BUDGET_REMAIN, call.getString("budgetRemainText", ""));
            int pct = Math.max(0, Math.min(100, call.getInt("budgetPct", 0)));
            editor.putInt(WiseSpendWidgetProvider.KEY_BUDGET_PCT, pct);
            editor.putString(WiseSpendWidgetProvider.KEY_UPDATED_AT, call.getString("updatedAt", ""));
        } else {
            // Privacy guarantee: wipe cached figures immediately when disabled.
            editor.putString(WiseSpendWidgetProvider.KEY_BALANCE, "");
            editor.putString(WiseSpendWidgetProvider.KEY_MONTH_SPEND, "");
            editor.putString(WiseSpendWidgetProvider.KEY_BUDGET_REMAIN, "");
            editor.putInt(WiseSpendWidgetProvider.KEY_BUDGET_PCT, 0);
            editor.putString(WiseSpendWidgetProvider.KEY_UPDATED_AT, "");
        }
        editor.apply();

        WiseSpendWidgetProvider.refreshAll(context);
        JSObject out = new JSObject();
        out.put("ok", true);
        out.put("showFigures", showFigures);
        call.resolve(out);
    }
}
