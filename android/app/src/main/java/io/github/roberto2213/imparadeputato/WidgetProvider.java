package io.github.roberto2213.imparadeputato;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Widget "Chi è?": mostra una foto, il nome compare solo a richiesta.
 * I deputati da proporre li scrive l'app in files/widget.json (src/app/state/device.ts).
 */
public class WidgetProvider extends AppWidgetProvider {

    private static final String REVEAL = "io.github.roberto2213.imparadeputato.SCOPRI";
    private static final String NEXT = "io.github.roberto2213.imparadeputato.AVANTI";
    private static final String STATE = "widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        inBackground(context, () -> {
            for (int id : ids) show(context, manager, id, true, false);
        });
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (!REVEAL.equals(action) && !NEXT.equals(action)) {
            super.onReceive(context, intent);
            return;
        }
        int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return;
        inBackground(context, () -> show(context, AppWidgetManager.getInstance(context), id, NEXT.equals(action), REVEAL.equals(action)));
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        SharedPreferences.Editor editor = context.getSharedPreferences(STATE, Context.MODE_PRIVATE).edit();
        for (int id : ids) editor.remove("id" + id);
        editor.apply();
    }

    /** Alla chiusura dell'app: i widget ancora vuoti ricevono subito il primo deputato. */
    static void fillEmpty(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        SharedPreferences state = context.getSharedPreferences(STATE, Context.MODE_PRIVATE);
        List<Integer> empty = new ArrayList<>();
        for (int id : manager.getAppWidgetIds(new ComponentName(context, WidgetProvider.class))) {
            if (!state.contains("id" + id)) empty.add(id);
        }
        if (empty.isEmpty()) return;
        Context app = context.getApplicationContext();
        new Thread(() -> {
            for (int id : empty) show(app, manager, id, true, false);
        }).start();
    }

    /** La foto si scarica dalla rete: il lavoro va fuori dal thread principale senza che il sistema chiuda il processo. */
    private void inBackground(Context context, Runnable task) {
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                task.run();
            } finally {
                if (pending != null) pending.finish(); // manca se il sistema non è passato da una trasmissione
            }
        }).start();
    }

    private static synchronized void show(Context context, AppWidgetManager manager, int widget, boolean change, boolean reveal) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        SharedPreferences state = context.getSharedPreferences(STATE, Context.MODE_PRIVATE);
        List<JSONObject> deputies = read(context);
        String current = state.getString("id" + widget, null);
        JSONObject deputy = change ? null : find(deputies, current);
        Bitmap photo = deputy == null ? null : photo(context, deputy);
        if (deputy == null) {
            // Si prova qualche deputato diverso: senza rete si trova comunque una foto già salvata.
            Collections.shuffle(deputies);
            int downloads = 0;
            for (JSONObject candidate : deputies) {
                if (candidate.optString("id").equals(current)) continue;
                boolean saved = photoFile(context, candidate).exists();
                if (!saved && downloads++ >= 2) continue;
                photo = photo(context, candidate);
                if (photo == null) continue;
                deputy = candidate;
                break;
            }
            reveal = false;
        }

        if (deputy == null) {
            views.setViewVisibility(R.id.widget_photo, View.GONE);
            views.setTextViewText(R.id.widget_name, context.getString(R.string.widget_name));
            views.setTextViewText(R.id.widget_detail, context.getString(deputies.isEmpty() ? R.string.widget_open_app : R.string.widget_offline));
            views.setTextViewText(R.id.widget_button, context.getString(R.string.widget_retry));
            views.setOnClickPendingIntent(R.id.widget_button, broadcast(context, NEXT, widget));
            views.setOnClickPendingIntent(R.id.widget_text, open(context, null));
        } else {
            state.edit().putString("id" + widget, deputy.optString("id")).apply();
            views.setViewVisibility(R.id.widget_photo, View.VISIBLE);
            views.setImageViewBitmap(R.id.widget_photo, photo);
            views.setContentDescription(R.id.widget_photo, reveal ? deputy.optString("name") : context.getString(R.string.widget_photo));
            views.setTextViewText(R.id.widget_name, reveal ? deputy.optString("name") : context.getString(R.string.widget_name));
            String seat = deputy.isNull("seat") ? "" : " · " + context.getString(R.string.widget_seat, deputy.optInt("seat"));
            views.setTextViewText(R.id.widget_detail, reveal ? deputy.optString("group") + seat : "");
            views.setTextViewText(R.id.widget_button, context.getString(reveal ? R.string.widget_next : R.string.widget_reveal));
            PendingIntent tap = broadcast(context, reveal ? NEXT : REVEAL, widget);
            views.setOnClickPendingIntent(R.id.widget_button, tap);
            views.setOnClickPendingIntent(R.id.widget_photo, tap);
            views.setOnClickPendingIntent(R.id.widget_text, reveal ? open(context, deputy.optString("id")) : tap);
        }
        manager.updateAppWidget(widget, views);
    }

    private static PendingIntent broadcast(Context context, String action, int widget) {
        Intent intent = new Intent(context, WidgetProvider.class).setAction(action).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget);
        return PendingIntent.getBroadcast(context, widget, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Apre l'app, sulla scheda del deputato se indicato. */
    private static PendingIntent open(Context context, String deputy) {
        Intent intent = new Intent(context, MainActivity.class);
        if (deputy != null) intent.setAction(Intent.ACTION_VIEW).setData(Uri.parse("imparadeputato://apri/deputato/" + deputy));
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static List<JSONObject> read(Context context) {
        List<JSONObject> list = new ArrayList<>();
        try {
            File file = new File(context.getFilesDir(), "widget.json");
            JSONArray array = new JSONArray(new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8));
            for (int i = 0; i < array.length(); i++) list.add(array.getJSONObject(i));
        } catch (IOException | JSONException e) {
            // L'app non è ancora stata aperta.
        }
        return list;
    }

    private static JSONObject find(List<JSONObject> deputies, String id) {
        for (JSONObject deputy : deputies) if (deputy.optString("id").equals(id)) return deputy;
        return null;
    }

    private static File photoFile(Context context, JSONObject deputy) {
        File folder = new File(context.getFilesDir(), "foto-widget");
        folder.mkdirs();
        return new File(folder, deputy.optString("id").replaceAll("\\D", "") + ".jpg");
    }

    private static Bitmap photo(Context context, JSONObject deputy) {
        File file = photoFile(context, deputy);
        if (!file.exists() && !download(deputy.optString("photo"), file)) return null;
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(file.getPath(), options);
        // Le immagini di un widget hanno un limite di memoria: non servono più di 400 punti.
        options.inSampleSize = Math.max(1, options.outHeight / 400);
        options.inJustDecodeBounds = false;
        Bitmap bitmap = BitmapFactory.decodeFile(file.getPath(), options);
        if (bitmap == null) file.delete();
        return bitmap;
    }

    private static boolean download(String address, File target) {
        if (!address.startsWith("https://")) return false;
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(address).openConnection();
            connection.setConnectTimeout(4000);
            connection.setReadTimeout(4000);
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return false;
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            try (InputStream input = connection.getInputStream()) {
                byte[] buffer = new byte[8192];
                for (int n = input.read(buffer); n > 0; n = input.read(buffer)) {
                    bytes.write(buffer, 0, n);
                    if (bytes.size() > 2_000_000) return false;
                }
            }
            try (OutputStream output = new FileOutputStream(target)) {
                bytes.writeTo(output);
            }
            return true;
        } catch (IOException e) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }
}
