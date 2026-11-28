package com.wisespend.finance;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local plugins: optional device-credential app lock, and the window
        // colour behind the system bars.
        registerPlugin(AppLockPlugin.class);
        registerPlugin(ChromePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
