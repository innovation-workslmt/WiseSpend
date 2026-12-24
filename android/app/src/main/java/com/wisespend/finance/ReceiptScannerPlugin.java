package com.wisespend.finance;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.lang.reflect.Method;

/**
 * Local-first receipt capture & optional on-device OCR plugin.
 *
 * - Captures via the system camera into app-private cache (via FileProvider)
 *   or picks an image from the device gallery.
 * - Immediately deletes temporary cache files after extraction so sensitive
 *   receipts never persist on disk or leak into backups.
 * - Runs on-device OCR ONLY if an offline text-recognition library (such as
 *   bundled ML Kit `com.google.mlkit:text-recognition`) is linked at build time.
 *   By default WiseSpend omits INTERNET permission completely; when no offline
 *   OCR library is bundled, the captured preview is returned cleanly so the
 *   user can review it and parse/enter text manually.
 */
@CapacitorPlugin(
    name = "ReceiptScanner",
    permissions = {
        @Permission(strings = { Manifest.permission.CAMERA }, alias = "camera")
    }
)
public class ReceiptScannerPlugin extends Plugin {

    private File pendingPhotoFile = null;

    @PluginMethod
    public void isOcrAvailable(PluginCall call) {
        JSObject out = new JSObject();
        out.put("available", hasBundledMlKit());
        out.put("offlineOnly", true);
        call.resolve(out);
    }

    @PluginMethod
    public void captureReceipt(PluginCall call) {
        if (getPermissionState("camera") != PermissionState.GRANTED) {
            requestPermissionForAlias("camera", call, "cameraPermissionCallback");
            return;
        }
        launchCamera(call);
    }

    @PermissionCallback
    private void cameraPermissionCallback(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) {
            launchCamera(call);
        } else {
            call.reject("Camera permission was denied. You can still pick an image or paste receipt text.");
        }
    }

    private void launchCamera(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("no-activity");
            return;
        }
        try {
            File cacheDir = activity.getCacheDir();
            cleanupPendingFile();
            pendingPhotoFile = File.createTempFile("ws_receipt_", ".jpg", cacheDir);
            Uri photoUri = FileProvider.getUriForFile(
                activity,
                activity.getPackageName() + ".fileprovider",
                pendingPhotoFile
            );
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(call, intent, "onCameraResult");
        } catch (Exception e) {
            cleanupPendingFile();
            call.reject("Could not launch camera: " + e.getMessage());
        }
    }

    @PluginMethod
    public void pickReceipt(PluginCall call) {
        try {
            Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
            intent.setType("image/*");
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            startActivityForResult(call, Intent.createChooser(intent, "Select receipt image"), "onPickResult");
        } catch (Exception e) {
            call.reject("Could not open image picker: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void onCameraResult(PluginCall call, ActivityResult result) {
        if (result == null || result.getResultCode() != Activity.RESULT_OK || pendingPhotoFile == null || !pendingPhotoFile.exists()) {
            cleanupPendingFile();
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("cancelled", true);
            out.put("ocrAvailable", hasBundledMlKit());
            out.put("rawText", "");
            call.resolve(out);
            return;
        }
        try {
            Bitmap bmp = decodeSampledBitmap(pendingPhotoFile.getAbsolutePath(), 1600);
            processBitmap(call, bmp);
        } catch (Exception e) {
            call.reject("Could not read captured receipt: " + e.getMessage());
        } finally {
            cleanupPendingFile();
        }
    }

    @ActivityCallback
    private void onPickResult(PluginCall call, ActivityResult result) {
        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("cancelled", true);
            out.put("ocrAvailable", hasBundledMlKit());
            out.put("rawText", "");
            call.resolve(out);
            return;
        }
        Uri uri = result.getData().getData();
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("no-activity");
            return;
        }
        try (InputStream is = activity.getContentResolver().openInputStream(uri)) {
            if (is == null) {
                call.reject("Could not open selected image.");
                return;
            }
            Bitmap bmp = BitmapFactory.decodeStream(is);
            processBitmap(call, bmp);
        } catch (Exception e) {
            call.reject("Could not read selected receipt: " + e.getMessage());
        }
    }

    private void processBitmap(PluginCall call, Bitmap bmp) {
        if (bmp == null) {
            call.reject("Image could not be decoded.");
            return;
        }
        String preview = makePreviewDataUrl(bmp, 640);

        if (!hasBundledMlKit()) {
            JSObject out = new JSObject();
            out.put("ok", true);
            out.put("ocrAvailable", false);
            out.put("rawText", "");
            out.put("imagePreview", preview);
            out.put("message", "Image captured locally. Bundled offline OCR model is not included in this zero-INTERNET build — paste or enter receipt text to parse fields.");
            call.resolve(out);
            return;
        }

        // Reflection keeps the default APK free of ML Kit transitive INTERNET permissions.
        try {
            Class<?> inputImageCls = Class.forName("com.google.mlkit.vision.common.InputImage");
            Method fromBitmap = inputImageCls.getMethod("fromBitmap", Bitmap.class, int.class);
            Object image = fromBitmap.invoke(null, bmp, 0);

            Class<?> textRecCls = Class.forName("com.google.mlkit.vision.text.TextRecognition");
            Class<?> latinOptsCls = Class.forName("com.google.mlkit.vision.text.latin.TextRecognizerOptions");
            Object opts = latinOptsCls.getField("DEFAULT_OPTIONS").get(null);
            Method getClient = textRecCls.getMethod("getClient", Class.forName("com.google.mlkit.vision.text.TextRecognizerOptionsInterface"));
            Object client = getClient.invoke(null, opts);

            Method process = client.getClass().getMethod("process", inputImageCls);
            Object task = process.invoke(client, image);

            Class<?> onSuccessCls = Class.forName("com.google.android.gms.tasks.OnSuccessListener");
            Class<?> onFailureCls = Class.forName("com.google.android.gms.tasks.OnFailureListener");

            Object successProxy = java.lang.reflect.Proxy.newProxyInstance(
                onSuccessCls.getClassLoader(),
                new Class<?>[]{ onSuccessCls },
                (proxy, method, args) -> {
                    if ("onSuccess".equals(method.getName()) && args != null && args.length > 0 && args[0] != null) {
                        String text = "";
                        try {
                            Method getText = args[0].getClass().getMethod("getText");
                            Object res = getText.invoke(args[0]);
                            if (res != null) text = res.toString();
                        } catch (Exception ignored) {}
                        JSObject out = new JSObject();
                        out.put("ok", true);
                        out.put("ocrAvailable", true);
                        out.put("rawText", text);
                        out.put("imagePreview", preview);
                        call.resolve(out);
                    }
                    return null;
                }
            );

            Object failureProxy = java.lang.reflect.Proxy.newProxyInstance(
                onFailureCls.getClassLoader(),
                new Class<?>[]{ onFailureCls },
                (proxy, method, args) -> {
                    if ("onFailure".equals(method.getName())) {
                        JSObject out = new JSObject();
                        out.put("ok", true);
                        out.put("ocrAvailable", false);
                        out.put("rawText", "");
                        out.put("imagePreview", preview);
                        out.put("message", "On-device OCR could not read this image. Please review and enter fields manually.");
                        call.resolve(out);
                    }
                    return null;
                }
            );

            task.getClass().getMethod("addOnSuccessListener", onSuccessCls).invoke(task, successProxy);
            task.getClass().getMethod("addOnFailureListener", onFailureCls).invoke(task, failureProxy);
        } catch (Exception e) {
            JSObject out = new JSObject();
            out.put("ok", true);
            out.put("ocrAvailable", false);
            out.put("rawText", "");
            out.put("imagePreview", preview);
            out.put("message", "Offline OCR unavailable on this build. Enter or paste receipt text to extract fields.");
            call.resolve(out);
        }
    }

    private boolean hasBundledMlKit() {
        try {
            Class.forName("com.google.mlkit.vision.text.TextRecognition");
            return true;
        } catch (ClassNotFoundException e) {
            return false;
        }
    }

    private Bitmap decodeSampledBitmap(String path, int maxDim) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(path, bounds);
        int sample = 1;
        while ((bounds.outWidth / sample) > maxDim || (bounds.outHeight / sample) > maxDim) {
            sample *= 2;
        }
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sample;
        return BitmapFactory.decodeFile(path, opts);
    }

    private String makePreviewDataUrl(Bitmap bmp, int maxWidth) {
        int w = bmp.getWidth();
        int h = bmp.getHeight();
        Bitmap scaled = bmp;
        if (w > maxWidth && w > 0) {
            int nh = Math.max(1, Math.round((h * (float) maxWidth) / w));
            scaled = Bitmap.createScaledBitmap(bmp, maxWidth, nh, true);
        }
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        scaled.compress(Bitmap.CompressFormat.JPEG, 72, baos);
        return "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
    }

    private void cleanupPendingFile() {
        if (pendingPhotoFile != null) {
            try {
                if (pendingPhotoFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    pendingPhotoFile.delete();
                }
            } catch (Exception ignored) {}
            pendingPhotoFile = null;
        }
    }
}
