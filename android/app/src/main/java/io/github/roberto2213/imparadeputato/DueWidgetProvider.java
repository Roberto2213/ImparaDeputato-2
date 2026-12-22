package io.github.roberto2213.imparadeputato;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.widget.RemoteViews;
import java.time.LocalDate;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Widget "Da ripassare": quanti deputati tocca ripassare oggi, anche se l'app non è stata aperta. */
public class DueWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        if (ids.length == 0) return;
        manager.updateAppWidget(ids, views(context, LocalDate.now()));
    }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, DueWidgetProvider.class));
        if (ids.length > 0) manager.updateAppWidget(ids, views(context, LocalDate.now()));
    }

    static RemoteViews views(Context context, LocalDate today) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_due);
        int due = due(WidgetFiles.read(context, "ripasso.json"), today);
        String text;
        if (due < 0) text = context.getString(R.string.widget_open_app);
        else if (due == 0) text = context.getString(R.string.widget_due_none);
        else text = context.getResources().getQuantityString(R.plurals.widget_due, due);
        views.setTextViewText(R.id.widget_due_count, due < 0 ? "–" : String.valueOf(due));
        views.setTextViewText(R.id.widget_due_text, text);
        views.setOnClickPendingIntent(android.R.id.background, WidgetFiles.open(context, due > 0 ? "ripassa" : null));
        return views;
    }

    /** L'app scrive il conteggio dei prossimi giorni, dal primo in poi; oltre l'ultimo vale l'ultimo. -1 se manca. */
    static int due(String json, LocalDate today) {
        if (json == null) return -1;
        try {
            JSONObject data = new JSONObject(json);
            JSONArray counts = data.getJSONArray("counts");
            long day = today.toEpochDay() - LocalDate.parse(data.getString("from")).toEpochDay();
            return counts.getInt((int) Math.max(0, Math.min(day, counts.length() - 1)));
        } catch (JSONException | java.time.DateTimeException e) {
            return -1;
        }
    }
}
