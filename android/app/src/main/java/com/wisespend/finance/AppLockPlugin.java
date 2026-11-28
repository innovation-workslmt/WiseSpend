package com.wisespend.finance;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Optional app lock.
 *
 * WiseSpend never stores a password, a PIN or any biometric data: this hands the
 * check to the operating system and only learns "yes" or "no". If the device has
 * no screen lock the plugin reports that it is unavailable and the app simply
 * stays unlocked.
 */
@CapacitorPlugin(name = "AppLock")
public class AppLockPlugin extends Plugin {

    private static final int BIOMETRIC_OR_CREDENTIAL =
            BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", canAuthenticate());
        call.resolve(result);
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        final String title = call.getString("title", "Unlock WiseSpend");
        final String subtitle = call.getString("subtitle", "Your records stay on this device");

        if (!canAuthenticate()) {
            resolveNo(call, "no-screen-lock");
            return;
        }

        FragmentActivity activity = (FragmentActivity) getActivity();
        if (activity == null) {
            resolveNo(call, "no-activity");
            return;
        }

        BiometricManager manager = BiometricManager.from(getContext());
        boolean biometricReady =
                manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS;
        boolean credentialCombined = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R;

        if (!biometricReady && !credentialCombined) {
            // Older Android with only a PIN/pattern: use the system's own prompt.
            showDeviceCredential(call, title, subtitle);
            return;
        }

        BiometricPrompt.PromptInfo.Builder info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                // API 30+ can offer fingerprint, face and the screen lock together.
                .setAllowedAuthenticators(credentialCombined ? BIOMETRIC_OR_CREDENTIAL : BiometricManager.Authenticators.BIOMETRIC_WEAK);
        if (!credentialCombined) {
            info.setNegativeButtonText("Cancel");
        }

        final PluginCall pending = call;
        activity.runOnUiThread(() -> {
            BiometricPrompt prompt = new BiometricPrompt(activity,
                    ContextCompat.getMainExecutor(getContext()),
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                            JSObject ok = new JSObject();
                            ok.put("authenticated", true);
                            pending.resolve(ok);
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                            JSObject no = new JSObject();
                            no.put("authenticated", false);
                            no.put("reason", errString == null ? "" : errString.toString());
                            pending.resolve(no);
                        }
                    });
            prompt.authenticate(info.build());
        });
    }

    private void showDeviceCredential(PluginCall call, String title, String subtitle) {
        KeyguardManager keyguard = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        if (keyguard == null || !keyguard.isDeviceSecure()) {
            resolveNo(call, "no-screen-lock");
            return;
        }
        Intent intent = keyguard.createConfirmDeviceCredentialIntent(title, subtitle);
        if (intent == null) {
            resolveNo(call, "unsupported");
            return;
        }
        startActivityForResult(call, intent, "credentialResult");
    }

    @ActivityCallback
    private void credentialResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject out = new JSObject();
        boolean ok = result.getResultCode() == Activity.RESULT_OK;
        out.put("authenticated", ok);
        if (!ok) out.put("reason", "Cancelled");
        call.resolve(out);
    }

    private boolean canAuthenticate() {
        BiometricManager manager = BiometricManager.from(getContext());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            return manager.canAuthenticate(BIOMETRIC_OR_CREDENTIAL) == BiometricManager.BIOMETRIC_SUCCESS;
        }
        if (manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)
                == BiometricManager.BIOMETRIC_SUCCESS) {
            return true;
        }
        KeyguardManager keyguard = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        return keyguard != null && keyguard.isDeviceSecure();
    }

    private void resolveNo(PluginCall call, String reason) {
        JSObject out = new JSObject();
        out.put("authenticated", false);
        out.put("reason", reason);
        call.resolve(out);
    }
}
