package io.github.roberto2213.imparadeputato;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/** Parti comuni ai widget. */
final class WidgetFiles {

    private WidgetFiles() {}

    /** Un file scritto dall'app, o null se non è ancora stata aperta. */
    static String read(Context context, String name) {
        try {
            return new String(Files.readAllBytes(new File(context.getFilesDir(), name).toPath()), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return null;
        }
    }

    /** Apre l'app; con un percorso, direttamente lì (imparadeputato://apri/...). */
    static PendingIntent open(Context context, String path) {
        Intent intent = new Intent(context, MainActivity.class);
        if (path != null) intent.setAction(Intent.ACTION_VIEW).setData(Uri.parse("imparadeputato://apri/" + path));
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
