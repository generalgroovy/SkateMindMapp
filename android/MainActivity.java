package io.github.generalgroovy.skatetree;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JsPromptResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Collections;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

public final class MainActivity extends Activity {
    // Preserve 1.3's exact origin and default WebView profile for localStorage.
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final String PAGE = ORIGIN + "index.html";
    private static final int EXPORT = 10, IMPORT = 11;
    private static final int PAPER = Color.rgb(248, 247, 239);
    private WebView web;
    private boolean ready;
    private String pendingImport;
    private byte[] pendingExport;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(PAPER);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(PAPER);
            getWindow().setNavigationBarColor(PAPER);
        }

        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest request) {
                return true; // Only the explicit loadUrl below can navigate the app.
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("GET".equals(request.getMethod()) && uri.toString().startsWith(ORIGIN)) {
                    // Ignore queries and SVG fragments. Only exact packaged paths resolve.
                    String path = uri.getEncodedPath().substring(1);
                    String mime = PackagedAssets.mime(path);
                    if (mime != null) {
                        String encoding = mime.equals("image/png") || mime.startsWith("font/") ? null : "UTF-8";
                        try {
                            return new WebResourceResponse(mime, encoding, 200, "OK",
                                Collections.singletonMap("Content-Security-Policy",
                                    "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; "
                                    + "frame-src 'none'; form-action 'none'; base-uri 'none'"),
                                getAssets().open(path));
                        } catch (IOException ignored) { /* Fail closed. */ }
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", null, null);
            }
            @Override public void onPageFinished(WebView w, String url) {
                ready = PAGE.equals(url);
                deliverImport();
            }
        });
        // WebChromeClient also supplies native alert() and confirm() dialogs.
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsPrompt(WebView w, String url, String message,
                                                String data, JsPromptResult result) {
                result.cancel();
                if (!PAGE.equals(url)) return true;
                if ("skatetree:export".equals(message)) {
                    // Keep the prompt small. Read the complete string after the dialog returns.
                    w.post(() -> w.evaluateJavascript("window.takeBackup()", MainActivity.this::startExport));
                } else if ("skatetree:import".equals(message)) {
                    pickDocument(IMPORT);
                }
                return true;
            }
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::handleBack);
        }
        web.loadUrl(PAGE);
    }

    private void handleBack() {
        web.evaluateJavascript("window.goBack && window.goBack()", answer -> {
            if (!"true".equals(answer)) finish();
        });
    }

    @Override public void onBackPressed() { handleBack(); }

    private void toast(String message) {
        runOnUiThread(() -> Toast.makeText(getApplicationContext(), message, Toast.LENGTH_SHORT).show());
    }

    private void startExport(String value) {
        if (isFinishing() || isDestroyed()) return;
        try {
            // evaluateJavascript encodes the returned JS string as a JSON string.
            Object decoded = value == null ? null : new JSONTokener(value).nextValue();
            if (!(decoded instanceof String)) {
                toast("Could not read the backup. Try again.");
                return;
            }
            pendingExport = BackupIO.encode((String) decoded);
            pickDocument(EXPORT);
        } catch (BackupIO.TooLarge e) {
            toast("Backup exceeds 1 MiB.");
        } catch (JSONException e) {
            toast("Could not read the backup. Try again.");
        }
    }

    private void pickDocument(int request) {
        boolean save = request == EXPORT;
        Intent picker = new Intent(save ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT);
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType(save ? "application/json" : "*/*");
        if (save) picker.putExtra(Intent.EXTRA_TITLE, "skatetree-progress.json");
        try {
            startActivityForResult(picker, request);
        } catch (RuntimeException e) {
            pendingExport = null;
            toast("File picker unavailable.");
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != EXPORT && request != IMPORT) return;
        // Never put large backups in an Activity state Bundle. If Android reclaimed
        // the process, do not write an empty or newly generated file in its place.
        byte[] payload = pendingExport;
        pendingExport = null;
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        if (!"content".equals(uri.getScheme())) return;
        if (request == EXPORT && payload == null) {
            toast("Export interrupted. Try again.");
            return;
        }
        new Thread(() -> {
            try {
                if (request == EXPORT) {
                    try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                        if (out == null) throw new IOException();
                        out.write(payload);
                    }
                    toast("Progress exported.");
                } else {
                    try (InputStream in = getContentResolver().openInputStream(uri)) {
                        if (in == null) throw new IOException();
                        String quoted = JSONObject.quote(BackupIO.read(in));
                        runOnUiThread(() -> {
                            pendingImport = quoted;
                            deliverImport();
                        });
                    }
                }
            } catch (BackupIO.TooLarge e) {
                toast("Backup exceeds 1 MiB. Progress unchanged.");
            } catch (IOException | RuntimeException e) {
                toast("File operation failed. Progress unchanged.");
            }
        }, "SkateTree-file").start();
    }

    private void deliverImport() {
        // The picker can return before a recreated WebView has loaded its modules.
        if (!ready || pendingImport == null || isDestroyed() || isFinishing()) return;
        web.evaluateJavascript("window.receiveBackup(" + pendingImport + ")", null);
        pendingImport = null;
    }
}
