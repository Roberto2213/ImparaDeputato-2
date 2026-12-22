package io.github.roberto2213.imparadeputato;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.content.Context;
import android.graphics.Bitmap;
import android.os.Looper;
import android.view.View;
import android.widget.TextView;
import androidx.test.core.app.ApplicationProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.LocalDate;
import java.util.function.BooleanSupplier;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAppWidgetManager;

/** Il widget senza telefono: foto coperta, nome a richiesta, deputato successivo. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 36, application = android.app.Application.class)
public class WidgetProviderTest {

    private final Context context = ApplicationProvider.getApplicationContext();
    private ShadowAppWidgetManager widgets;

    @Before
    public void setUp() {
        widgets = shadowOf(android.appwidget.AppWidgetManager.getInstance(context));
    }

    /** Scrive l'elenco come fa l'app, con le foto già salvate per non usare la rete. */
    private void writeDeputies() throws Exception {
        String list = "[{\"id\":\"1\",\"name\":\"Rossi Anna\",\"group\":\"Gruppo A\",\"seat\":12,\"photo\":\"https://esempio.invalid/1.jpg\"},"
            + "{\"id\":\"2\",\"name\":\"Verdi Ugo\",\"group\":\"Gruppo B\",\"seat\":null,\"photo\":\"https://esempio.invalid/2.jpg\"}]";
        Files.write(new File(context.getFilesDir(), "widget.json").toPath(), list.getBytes(StandardCharsets.UTF_8));
        File folder = new File(context.getFilesDir(), "foto-widget");
        folder.mkdirs();
        for (String id : new String[] { "1", "2" }) {
            try (OutputStream output = new FileOutputStream(new File(folder, id + ".jpg"))) {
                Bitmap.createBitmap(30, 40, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.JPEG, 80, output);
            }
        }
    }

    private String text(int widget, int view) {
        return ((TextView) widgets.getViewFor(widget).findViewById(view)).getText().toString();
    }

    /** Il widget lavora su un altro thread. */
    private static void await(BooleanSupplier done) throws InterruptedException {
        for (int i = 0; i < 200; i++) {
            shadowOf(Looper.getMainLooper()).idle();
            if (done.getAsBoolean()) return;
            Thread.sleep(25);
        }
        throw new AssertionError("Il widget non si è aggiornato");
    }

    private void tap(int widget) {
        widgets.getViewFor(widget).findViewById(R.id.widget_button).performClick();
    }

    @Test
    public void scopreIlNomeEPassaAlSuccessivo() throws Exception {
        writeDeputies();
        int widget = widgets.createWidget(WidgetProvider.class, R.layout.widget);
        WidgetProvider.fillEmpty(context);
        await(() -> text(widget, R.id.widget_detail).isEmpty());
        assertEquals("Chi è?", text(widget, R.id.widget_name));
        assertEquals("", text(widget, R.id.widget_detail));

        tap(widget);
        await(() -> text(widget, R.id.widget_button).equals("Avanti"));
        String first = text(widget, R.id.widget_name);
        assertTrue(first.equals("Rossi Anna") || first.equals("Verdi Ugo"));
        assertTrue(text(widget, R.id.widget_detail).startsWith("Gruppo "));

        tap(widget);
        await(() -> text(widget, R.id.widget_detail).isEmpty());
        tap(widget);
        await(() -> text(widget, R.id.widget_button).equals("Avanti"));
        assertEquals(first.equals("Rossi Anna") ? "Verdi Ugo" : "Rossi Anna", text(widget, R.id.widget_name));
    }

    @Test
    public void senzaElencoInvitaAdAprireLApp() throws Exception {
        int widget = widgets.createWidget(WidgetProvider.class, R.layout.widget);
        WidgetProvider.fillEmpty(context);
        await(() -> text(widget, R.id.widget_button).equals("Riprova"));
        assertEquals("Apri l'app una volta", text(widget, R.id.widget_detail));
        assertEquals(View.GONE, widgets.getViewFor(widget).findViewById(R.id.widget_photo).getVisibility());
    }

    @Test
    public void contaIRipassiDelGiorno() {
        String json = "{\"from\":\"2026-12-22\",\"counts\":[0,3,7]}";
        assertEquals(0, DueWidgetProvider.due(json, LocalDate.of(2026, 12, 22)));
        assertEquals(3, DueWidgetProvider.due(json, LocalDate.of(2026, 12, 23)));
        assertEquals("dopo l'ultimo giorno vale l'ultimo", 7, DueWidgetProvider.due(json, LocalDate.of(2027, 3, 1)));
        assertEquals("orologio spostato indietro", 0, DueWidgetProvider.due(json, LocalDate.of(2026, 1, 1)));
        assertEquals(-1, DueWidgetProvider.due(null, LocalDate.of(2026, 12, 22)));
        assertEquals(-1, DueWidgetProvider.due("{}", LocalDate.of(2026, 12, 22)));
    }

    @Test
    public void ilWidgetDelRipassoMostraIlConteggio() throws Exception {
        String json = "{\"from\":\"2020-01-01\",\"counts\":[4]}";
        Files.write(new File(context.getFilesDir(), "ripasso.json").toPath(), json.getBytes(StandardCharsets.UTF_8));
        int widget = widgets.createWidget(DueWidgetProvider.class, R.layout.widget_due);
        DueWidgetProvider.refresh(context);
        assertEquals("4", text(widget, R.id.widget_due_count));
        assertEquals("deputati da ripassare", text(widget, R.id.widget_due_text));
    }
}
