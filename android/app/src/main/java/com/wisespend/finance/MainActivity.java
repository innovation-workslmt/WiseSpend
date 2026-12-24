package com.wisespend.finance;

import android.content.Intent;
import android.os.Bundle;

import androidx.activity.EdgeToEdge;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Android 15 edge-to-edge compatibility across API 23–35.
        EdgeToEdge.enable(this);

        // Local plugins: platform app lock, system chrome/FLAG_SECURE,
        // offline receipt scanner, and privacy-gated widget/shortcut bridge.
        registerPlugin(AppLockPlugin.class);
        registerPlugin(ChromePlugin.class);
        registerPlugin(ReceiptScannerPlugin.class);
        registerPlugin(WidgetBridgePlugin.class);

        super.onCreate(savedInstanceState);
        forwardShortcutIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        forwardShortcutIntent(intent);
    }

    private void forwardShortcutIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getStringExtra("ws_action");
        if (action != null && !action.trim().isEmpty()) {
            WidgetBridgePlugin.setPendingAction(action);
            // Clear so activity recreation (rotation) does not replay the shortcut.
            intent.removeExtra("ws_action");
        }
    }
}
