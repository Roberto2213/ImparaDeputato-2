package io.github.roberto2213.imparadeputato;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Quello che le pagine non possono chiedere ad Android con i componenti già pronti (src/app/state/device.ts). */
@CapacitorPlugin(name = "Dispositivo")
public class DevicePlugin extends Plugin {

    private static final String PLAY_STORE = "com.android.vending";

    @PluginMethod
    public void info(PluginCall call) {
        JSObject result = new JSObject();
        result.put("fromStore", PLAY_STORE.equals(installer(getContext())));
        result.put("canPin", AppWidgetManager.getInstance(getContext()).isRequestPinAppWidgetSupported());
        call.resolve(result);
    }

    /** Android chiede conferma e mette il widget sulla schermata principale. */
    @PluginMethod
    public void pinWidget(PluginCall call) {
        Class<?> provider = "ripasso".equals(call.getString("name")) ? DueWidgetProvider.class : WidgetProvider.class;
        AppWidgetManager.getInstance(getContext()).requestPinAppWidget(new ComponentName(getContext(), provider), null, null);
        call.resolve();
    }

    private static String installer(Context context) {
        PackageManager packages = context.getPackageManager();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                return packages.getInstallSourceInfo(context.getPackageName()).getInstallingPackageName();
            }
            return packages.getInstallerPackageName(context.getPackageName());
        } catch (PackageManager.NameNotFoundException | IllegalArgumentException e) {
            return null;
        }
    }
}
