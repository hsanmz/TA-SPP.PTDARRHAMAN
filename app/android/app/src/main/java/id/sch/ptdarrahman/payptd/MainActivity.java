package id.sch.ptdarrahman.payptd;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final int SURFACE_COLOR = Color.parseColor("#FFFFFF");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Call before super.onCreate() and force light bar style so status/nav icons
        // stay dark and legible against PayPTD's light UI even in system dark mode.
        EdgeToEdge.enable(
            this,
            SystemBarStyle.light(SURFACE_COLOR, SURFACE_COLOR),
            SystemBarStyle.light(SURFACE_COLOR, SURFACE_COLOR)
        );
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        View decorView = window.getDecorView();
        decorView.setBackgroundColor(SURFACE_COLOR);

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        controller.setAppearanceLightStatusBars(true);
        controller.setAppearanceLightNavigationBars(true);

        View content = findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(SURFACE_COLOR);
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
                Insets bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                boolean keyboardVisible =
                    (window.getAttributes().softInputMode & WindowManager.LayoutParams.SOFT_INPUT_MASK_ADJUST)
                        != WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING
                    && insets.isVisible(WindowInsetsCompat.Type.ime());

                v.setPadding(
                    bars.left,
                    bars.top,
                    bars.right,
                    keyboardVisible ? Math.max(bars.bottom, ime.bottom) : bars.bottom
                );

                // Zero out insets passed to WebView instead of returning CONSUMED
                // (Chromium bug 461332423) so CSS env(safe-area-inset-*) does not double-pad.
                return new WindowInsetsCompat.Builder(insets)
                    .setInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(),
                        Insets.NONE
                    )
                    .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                    .setVisible(WindowInsetsCompat.Type.ime(), false)
                    .build();
            });
            ViewCompat.requestApplyInsets(content);
        }
    }
}
