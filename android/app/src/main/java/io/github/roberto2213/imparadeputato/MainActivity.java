package io.github.roberto2213.imparadeputato;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(DevicePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onStop() {
        super.onStop();
        WidgetProvider.fillEmpty(this);
        DueWidgetProvider.refresh(this);
    }
}
