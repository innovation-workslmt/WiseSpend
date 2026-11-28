#!/usr/bin/env bash
# Installs the Android SDK packages WiseSpend builds against.
set -e
export ANDROID_HOME="$HOME/Android/sdk"
CLT="$ANDROID_HOME/cmdline-tools/latest"
SDK_JAR="$CLT/lib/sdkmanager-classpath.jar"

sdk() {
  java -Dcom.android.sdklib.toolsdir="$CLT" -cp "$SDK_JAR" \
    com.android.sdklib.tool.sdkmanager.SdkManagerCli --sdk_root="$ANDROID_HOME" "$@"
}

yes | sdk --licenses > /tmp/sdk-licenses.log 2>&1 || true
sdk "platform-tools" "platforms;android-35" "build-tools;35.0.0"
echo "SDK packages installed:"
ls "$ANDROID_HOME"
