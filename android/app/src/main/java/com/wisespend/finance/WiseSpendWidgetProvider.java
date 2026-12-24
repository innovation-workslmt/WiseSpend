package com.wisespend.finance;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/**
 * WiseSpend 3.0 privacy-gated home-screen widget.
 *
 * Security & privacy guarantee:
 *   - Defaults to hidden mode (`showFigures = false`), rendering masked
 *     placeholders (`••••`) so financial figures never appear on a shared
 *     home screen unless the user explicitly enables it in Settings -> Android.
 *   - Reads only pre-formatted summary strings from private MODE_PRIVATE
 *     SharedPreferences (`wisespend_widget_prefs`), which is excluded from
 *     Android OS backups and device-transfer rules.
 *   - Zero network calls and zero background polling.
 */
public class WiseSpendWidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "wisespend_widget_prefs";
    public static final String KEY_SHOW_FIGURES = "showFigures";
    public static final String KEY_BALANCE = "balanceText";
    public static final String KEY_MONTH_SPEND = "monthSpendText";
    public static final String KEY_BUDGET_REMAIN = "budgetRemainText";
    public static final String KEY_BUDGET_PCT = "budgetPct";
    public static final String KEY_UPDATED_AT = "updatedAt";

    private static final String MASK = "\u2022\u2022\u2022\u2022";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, manager, appWidgetId);
        }
    }

    public static void refreshAll(Context context) {
        if (context == null) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, WiseSpendWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids == null || ids.length == 0) return;
        for (int id : ids) {
            updateWidget(context, manager, id);
        }
    }

    private static void updateWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean showFigures = prefs.getBoolean(KEY_SHOW_FIGURES, false);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_wisespend);

        if (showFigures) {
            String bal = prefs.getString(KEY_BALANCE, "");
            String spend = prefs.getString(KEY_MONTH_SPEND, "");
            String remain = prefs.getString(KEY_BUDGET_REMAIN, "");
            int pct = Math.max(0, Math.min(100, prefs.getInt(KEY_BUDGET_PCT, 0)));
            String updated = prefs.getString(KEY_UPDATED_AT, "");

            views.setTextViewText(R.id.widget_balance, bal.isEmpty() ? "\u2014" : bal);
            views.setTextViewText(R.id.widget_spend, spend.isEmpty() ? "\u2014" : spend);
            views.setTextViewText(R.id.widget_budget, remain.isEmpty() ? "\u2014" : remain);
            views.setProgressBar(R.id.widget_budget_bar, 100, pct, false);
            views.setTextViewText(
                    R.id.widget_footer,
                    updated.isEmpty() ? "On-device summary" : "Updated " + updated
            );
        } else {
            views.setTextViewText(R.id.widget_balance, MASK);
            views.setTextViewText(R.id.widget_spend, MASK);
            views.setTextViewText(R.id.widget_budget, MASK);
            views.setProgressBar(R.id.widget_budget_bar, 100, 0, false);
            views.setTextViewText(
                    R.id.widget_footer,
                    context.getString(R.string.widget_hidden_hint)
            );
        }

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

        // Tap anywhere on the card to open WiseSpend.
        Intent openApp = new Intent(context, MainActivity.class);
        openApp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(context, 101, openApp, piFlags);
        views.setOnClickPendingIntent(R.id.widget_root, openPending);

        // Quick-add expense action pill launches directly into Expense modal.
        Intent addExpense = new Intent(context, MainActivity.class);
        addExpense.putExtra("ws_action", "add_expense");
        addExpense.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent addPending = PendingIntent.getActivity(context, 102, addExpense, piFlags);
        views.setOnClickPendingIntent(R.id.widget_add_btn, addPending);

        manager.updateAppWidget(appWidgetId, views);
    }
}
