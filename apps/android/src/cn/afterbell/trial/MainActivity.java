package cn.afterbell.trial;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.view.View;
import android.view.WindowInsets;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private FrameLayout root;
    private WebView browser;
    private DocumentFiles files;
    private boolean setup;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xfffcf9f6);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                // The page itself uses safe-area-inset, so don't apply it twice.
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        open(TrialOrigin.SETUP);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void open(String base) {
        releasePage();
        setup = TrialOrigin.SETUP.equals(base);
        WebView web = new WebView(this);
        browser = web;
        web.setBackgroundColor(0xfffcf9f6);
        web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setSupportMultipleWindows(true); // Popup requests are never granted.
        settings.setUserAgentString(settings.getUserAgentString() + " AfterBellTrial/0.12.5");
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        if (!setup) files = new DocumentFiles(this);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result,
                    FileChooserParams params) {
                return view == browser && files != null && files.choose(result, params);
            }
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
        });
        web.setWebViewClient(new LocalClient(base));
        root.addView(web, -1, -1);
        web.loadUrl(base + "/");
    }

    private final class LocalClient extends WebViewClient {
        private final String base;
        LocalClient(String base) { this.base = base; }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (view != browser || !request.isForMainFrame() || !request.getMethod().equals("GET")) return true;
            String url = request.getUrl().toString();
            TrialOrigin target = setup ? TrialOrigin.connect(url) : null;
            if (target != null || (!setup && url.equals(base + TrialOrigin.CHANGE))) {
                view.post(() -> {
                    if (!isFinishing() && browser == view)
                        open(target == null ? TrialOrigin.SETUP : target.base);
                });
            }
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String url = request.getUrl().toString();
            String method = request.getMethod();
            boolean main = request.isForMainFrame();
            String file = TrialOrigin.asset(base, url, method, main);
            if (file != null) {
                try {
                    InputStream data = getAssets().open(file);
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Cache-Control", "no-store");
                    headers.put("X-Content-Type-Options", "nosniff");
                    headers.put("Content-Security-Policy", "default-src 'none'; script-src 'self'; "
                            + "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; "
                            + "connect-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
                    return new WebResourceResponse(mime(file), null, 200, "OK", headers, data);
                } catch (IOException missing) {
                    // A missing asset may never fall through to a server-side script.
                }
            } else if (TrialOrigin.api(base, url, method, main)) {
                // Let Chromium handle the actual POST body, cookies and origin checks.
                return null;
            }
            return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", null,
                    new ByteArrayInputStream(new byte[0]));
        }

        @Override public void onPageFinished(WebView view, String url) {
            if (view != browser || !url.equals(base + "/")) return;
            if (files != null) files.attach(view, Uri.parse(base));
        }

        @Override public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
            if (view == browser) {
                releasePage();
                Toast.makeText(MainActivity.this, "页面已关闭，请重新连接", Toast.LENGTH_LONG).show();
                finish();
            }
            return true;
        }
    }

    private static String mime(String file) {
        if (file.endsWith(".html")) return "text/html";
        if (file.endsWith(".css")) return "text/css";
        if (file.endsWith(".js")) return "text/javascript";
        if (file.endsWith(".svg")) return "image/svg+xml";
        if (file.endsWith(".webp")) return "image/webp";
        if (file.endsWith(".png")) return "image/png";
        return "font/woff2";
    }

    private void back() {
        WebView current = browser;
        if (current == null || setup) { moveTaskToBack(true); return; }
        current.evaluateJavascript("typeof window.afterBellBack === 'function' && window.afterBellBack() === true",
                handled -> { if (current == browser && !"true".equals(handled)) moveTaskToBack(true); });
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { back(); }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (files != null) files.result(code, result, data);
    }

    @Override protected void onPause() {
        if (browser != null) browser.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (browser != null) browser.onResume();
    }

    private void releasePage() {
        if (files != null) { files.close(); files = null; }
        if (browser != null) {
            root.removeView(browser);
            browser.destroy();
            browser = null;
        }
    }

    @Override protected void onDestroy() {
        releasePage();
        super.onDestroy();
    }
}
