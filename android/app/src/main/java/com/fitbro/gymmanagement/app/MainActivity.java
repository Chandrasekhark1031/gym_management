package com.fitbro.gymmanagement.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Thin native container for the existing FitBro Sites deployment.
 * The website, including all authentication, operates at its original HTTPS origin.
 */
public final class MainActivity extends Activity {
    private static final int CHOOSE_IMAGE = 10;
    private static final int SAVE_CSV = 11;
    private static final int MAX_CSV_BYTES = 8 * 1024 * 1024;
    private static final int BACKGROUND = Color.rgb(247, 247, 249);
    private FrameLayout root;
    private WebView web;
    private ProgressBar progress;
    private FrameLayout splashPanel;
    private int loadGeneration;
    private LinearLayout errorPanel;
    private TextView errorExplanation;
    private String lastTrustedUrl = UrlPolicy.HOME;
    private boolean failed;
    private boolean loginStartPending;
    private String loginStartScript;
    private ValueCallback<Uri[]> pendingUpload;
    private byte[] pendingCsv;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        root = new FrameLayout(this);
        root.setBackgroundColor(BACKGROUND);
        setContentView(root);
        configureInsets();

        web = new WebView(this);
        web.setBackgroundColor(BACKGROUND);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        root.addView(progress, new FrameLayout.LayoutParams(-1, dp(4), Gravity.TOP));
        progress.setProgressTintList(ColorStateList.valueOf(Color.rgb(181, 126, 18)));
        buildSplashPanel();
        buildErrorPanel();

        configureWebView();
        boolean restored = savedInstanceState != null
                && !savedInstanceState.getBoolean("fitbroLoginStartPending", false)
                && web.restoreState(savedInstanceState) != null
                && UrlPolicy.trusted(web.getUrl());
        if (!restored) load(UrlPolicy.LOGIN_START);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void configureInsets() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsAppearance(
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            }
            root.requestApplyInsets();
        } else if (Build.VERSION.SDK_INT >= 26) {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        } else {
            getWindow().setNavigationBarColor(Color.rgb(33, 39, 33));
        }
    }

    /** Branded, real loading state. It disappears as soon as the trusted page is ready. */
    private void buildSplashPanel() {
        splashPanel = new FrameLayout(this);
        splashPanel.setBackgroundColor(BACKGROUND);
        splashPanel.setClickable(true);
        ImageView artwork = new ImageView(this);
        artwork.setImageResource(R.drawable.fitbro_splash);
        artwork.setScaleType(ImageView.ScaleType.CENTER_CROP);
        artwork.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        splashPanel.addView(artwork, new FrameLayout.LayoutParams(-1, -1));
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        content.setPadding(dp(24), dp(20), dp(24), dp(20));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.fitbro_emblem);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        logo.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        int widthDp = getResources().getConfiguration().screenWidthDp;
        int heightDp = getResources().getConfiguration().screenHeightDp;
        int logoSize = Math.min(250, Math.max(120, Math.min((int)(widthDp * .65f), (int)(heightDp * .39f))));
        content.addView(logo, new LinearLayout.LayoutParams(dp(logoSize), dp(logoSize)));
        TextView brand = new TextView(this);
        brand.setText(R.string.app_name);
        // Italic glyphs can extend past the measured text bounds on OEM fonts.
        // Give the wordmark the whole available row with generous glyph padding.
        brand.setTextSize(Math.min(35f, Math.max(24f, widthDp * .10f)));
        brand.setTypeface(Typeface.create("sans-serif-black", Typeface.BOLD_ITALIC));
        brand.setTextColor(Color.rgb(25, 27, 31));
        brand.setGravity(Gravity.CENTER);
        brand.setIncludeFontPadding(true);
        brand.setPadding(dp(14), dp(4), dp(14), dp(6));
        brand.setMaxLines(1);
        if (Build.VERSION.SDK_INT >= 26) {
            brand.setAutoSizeTextTypeUniformWithConfiguration(24, 35, 1, android.util.TypedValue.COMPLEX_UNIT_SP);
        }
        LinearLayout.LayoutParams brandParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        brandParams.topMargin = dp(12);
        content.addView(brand, brandParams);
        ProgressBar ring = new ProgressBar(this);
        ring.setIndeterminate(true);
        ring.setIndeterminateTintList(ColorStateList.valueOf(Color.rgb(190, 136, 28)));
        ring.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LinearLayout.LayoutParams ringParams = new LinearLayout.LayoutParams(dp(43), dp(43));
        ringParams.topMargin = dp(26);
        content.addView(ring, ringParams);
        TextView loading = new TextView(this);
        loading.setText(R.string.loading);
        loading.setTextSize(15);
        loading.setTextColor(Color.rgb(66, 68, 75));
        loading.setGravity(Gravity.CENTER);
        loading.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        LinearLayout.LayoutParams loadingParams = new LinearLayout.LayoutParams(-2, -2);
        loadingParams.topMargin = dp(10);
        content.addView(loading, loadingParams);
        FrameLayout.LayoutParams center = new FrameLayout.LayoutParams(-1, -2, Gravity.CENTER);
        splashPanel.addView(content, center);
        root.addView(splashPanel, new FrameLayout.LayoutParams(-1, -1));
        splashPanel.setVisibility(View.GONE);
    }

    private void hideSplash() {
        if (splashPanel != null) splashPanel.setVisibility(View.GONE);
    }

    private void buildErrorPanel() {
        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(Gravity.CENTER);
        errorPanel.setPadding(dp(28), dp(24), dp(28), dp(24));
        errorPanel.setBackgroundColor(BACKGROUND);
        TextView heading = new TextView(this);
        heading.setText(R.string.offline_title);
        heading.setTextSize(23);
        heading.setTextColor(Color.rgb(31, 33, 38));
        heading.setGravity(Gravity.CENTER);
        errorPanel.addView(heading);
        errorExplanation = new TextView(this);
        errorExplanation.setText(R.string.offline_message);
        errorExplanation.setTextSize(16);
        errorExplanation.setGravity(Gravity.CENTER);
        errorExplanation.setPadding(0, dp(12), 0, dp(20));
        errorPanel.addView(errorExplanation);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(v -> load(loginStartPending ? UrlPolicy.LOGIN_START : lastTrustedUrl));
        errorPanel.addView(retry);
        Button home = new Button(this);
        home.setText(R.string.home);
        home.setOnClickListener(v -> load(UrlPolicy.LOGIN_START));
        errorPanel.addView(home);
        Button browser = new Button(this);
        browser.setText(R.string.open_browser);
        browser.setOnClickListener(v -> openExternal(UrlPolicy.HOME));
        errorPanel.addView(browser);
        root.addView(errorPanel, new FrameLayout.LayoutParams(-1, -1));
        errorPanel.setVisibility(View.GONE);
    }

    private void configureWebView() {
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setAllowFileAccess(false);
        // Required for user-selected content:// uploads. File URLs remain disabled.
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        if (Build.VERSION.SDK_INT >= 26) settings.setSafeBrowsingEnabled(true);
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, false);

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String destination = request.getUrl().toString();
                if (!request.isForMainFrame()) return !UrlPolicy.trusted(destination);
                if (UrlPolicy.trusted(destination)) return false;
                // External links never receive this WebView's private session cookie.
                if (request.hasGesture() && UrlPolicy.externalLink(destination)) {
                    openExternal(destination);
                } else {
                    // Never leave a blank screen when a server redirect is rejected.
                    showError(R.string.blocked_navigation_message);
                }
                return true;
            }

            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (!UrlPolicy.trusted(url)) {
                    view.stopLoading();
                    showError(R.string.blocked_navigation_message);
                    return;
                }
                lastTrustedUrl = url;
                failed = false;
                errorPanel.setVisibility(View.GONE);
                progress.setVisibility(View.VISIBLE);
            }

            @Override public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.GONE);
                if (UrlPolicy.trusted(url)) {
                    CookieManager.getInstance().flush();
                    // Apply app-only chrome and root-route guarding on every trusted page,
                    // including older WebViews without document-start script support.
                    if (!failed && UrlPolicy.trusted(view.getUrl()) && loginStartScript != null) {
                        view.evaluateJavascript(loginStartScript, value -> {
                            if (web == view && loginStartPending && !failed) {
                                loginStartPending = false;
                                lastTrustedUrl = UrlPolicy.trusted(view.getUrl())
                                        ? view.getUrl() : UrlPolicy.LOGIN;
                                view.setAlpha(1f);
                                hideSplash();
                            }
                        });
                    } else if (loginStartPending && !failed) {
                        loginStartPending = false;
                        view.setAlpha(1f);
                        hideSplash();
                    }
                }
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request,
                                                  WebResourceError error) {
                if (request.isForMainFrame()) showError();
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request,
                                                      WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400) showError();
            }

            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                // Never override certificate validation, even to restore a failed login.
                handler.cancel();
                if (error.getUrl().equals(view.getUrl())
                        || error.getUrl().equals(lastTrustedUrl)) showError();
            }

            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                cancelUpload();
                root.removeView(view);
                view.destroy();
                web = null;
                recreate();
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int percent) {
                if (!failed) {
                    progress.setProgress(percent);
                    progress.setVisibility(percent == 100 ? View.GONE : View.VISIBLE);
                }
            }

            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams info) {
                cancelUpload();
                if (!UrlPolicy.trusted(view.getUrl()) || pendingCsv != null) {
                    callback.onReceiveValue(null);
                    return true;
                }
                pendingUpload = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("image/*")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                        info.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(picker, CHOOSE_IMAGE);
                } catch (ActivityNotFoundException e) {
                    cancelUpload();
                    toast("No image picker is available on this phone.");
                }
                return true;
            }
        });

        installLoginStart();
        installCsvSupport();
        web.setDownloadListener((url, userAgent, disposition, mimeType, length) ->
                toast("This download needs a browser or an updated Android System WebView."));
    }

    private void installLoginStart() {
        try (InputStream input = getAssets().open("login-start.js");
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[1024];
            for (int n; (n = input.read(buffer)) != -1;) output.write(buffer, 0, n);
            loginStartScript = new String(output.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return;
        }
        // Use the very same packaged launcher art for the public header and
        // workspace brand marks. Do not change tenant-uploaded gym photos.
        try (ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            Bitmap logo = BitmapFactory.decodeResource(getResources(), R.drawable.fitbro_icon);
            if (logo != null) {
                try {
                    if (logo.compress(Bitmap.CompressFormat.PNG, 100, output)) {
                        String logoData = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
                        loginStartScript = loginStartScript.replace("__FITBRO_ANDROID_LOGO_BASE64__", logoData);
                    }
                } finally {
                    logo.recycle();
                }
            }
        } catch (Exception ignored) {
            // Keep login navigation working even if the branding asset cannot load.
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            try {
                WebViewCompat.addDocumentStartJavaScript(web, loginStartScript,
                        Collections.singleton(UrlPolicy.ORIGIN));
            } catch (RuntimeException ignored) {
                // onPageFinished applies the same safe same-origin routing fallback.
            }
        }
    }

    private void installCsvSupport() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        try {
            String script;
            try (InputStream input = getAssets().open("csv-download.js");
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096];
                for (int n; (n = input.read(buffer)) != -1;) output.write(buffer, 0, n);
                script = new String(output.toByteArray(), StandardCharsets.UTF_8);
            }
            WebViewCompat.addWebMessageListener(web, "fitbroCsvSave",
                    Collections.singleton(UrlPolicy.ORIGIN),
                    (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
                        if (isMainFrame && UrlPolicy.trusted(sourceOrigin.toString())
                                && UrlPolicy.trusted(view.getUrl())) {
                            handleCsvMessage(message.getData());
                        }
                    });
            WebViewCompat.addDocumentStartJavaScript(web, script,
                    Collections.singleton(UrlPolicy.ORIGIN));
        } catch (Exception e) {
            // Login and ordinary web navigation must work even without export support.
            toast("CSV export is unavailable in this WebView.");
        }
    }

    private void handleCsvMessage(String payload) {
        if (payload == null || payload.length() > MAX_CSV_BYTES * 4 / 3 + 2048) {
            toast("CSV is too large.");
            return;
        }
        if (pendingCsv != null || pendingUpload != null) {
            toast("Finish the active file operation first.");
            return;
        }
        try {
            JSONObject json = new JSONObject(payload);
            if (json.has("error")) {
                toast("CSV export failed or exceeds the 8 MB limit.");
                return;
            }
            String filename = json.getString("name");
            if (!filename.matches("[A-Za-z0-9_-]{1,100}\\.csv")) filename = "FitBro_Export.csv";
            byte[] bytes = Base64.decode(json.getString("data"), Base64.DEFAULT);
            if (bytes.length > MAX_CSV_BYTES) {
                toast("CSV is too large.");
                return;
            }
            pendingCsv = bytes;
            Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("text/csv")
                    .putExtra(Intent.EXTRA_TITLE, filename)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(save, SAVE_CSV);
        } catch (JSONException | IllegalArgumentException | ActivityNotFoundException e) {
            pendingCsv = null;
            toast("CSV export could not be opened.");
        }
    }

    private void load(String url) {
        failed = false;
        errorPanel.setVisibility(View.GONE);
        progress.setProgress(0);
        progress.setVisibility(View.VISIBLE);
        loginStartPending = UrlPolicy.LOGIN_START.equals(url);
        final int generation = ++loadGeneration;
        if (splashPanel != null) splashPanel.setVisibility(loginStartPending ? View.VISIBLE : View.GONE);
        if (web != null) {
            web.setAlpha(loginStartPending ? 0f : 1f);
            if (loginStartPending) {
                // Do not leave the view hidden if an older WebView omits the finish callback.
                WebView startingView = web;
                startingView.postDelayed(() -> {
                    if (web == startingView && generation == loadGeneration && loginStartPending && !failed) {
                        startingView.setAlpha(1f);
                        hideSplash();
                    }
                }, 8000);
            }
            web.loadUrl(UrlPolicy.trusted(url) ? url : UrlPolicy.LOGIN_START);
        }
    }

    private void showError() {
        showError(R.string.offline_message);
    }

    private void showError(int message) {
        failed = true;
        hideSplash();
        if (web != null) web.setAlpha(1f);
        errorExplanation.setText(message);
        progress.setVisibility(View.GONE);
        errorPanel.setVisibility(View.VISIBLE);
    }

    private void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))
                    .addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            toast("There is no app available to open this link.");
        }
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    private void cancelUpload() {
        ValueCallback<Uri[]> callback = pendingUpload;
        pendingUpload = null;
        if (callback != null) callback.onReceiveValue(null);
    }

    private boolean isGrantedContentUri(Uri uri, int permission) {
        return uri != null && "content".equals(uri.getScheme())
                && checkUriPermission(uri, Process.myPid(), Process.myUid(), permission)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void addImage(List<Uri> accepted, Uri uri) {
        // Accept only explicitly granted content images from the system picker.
        if (!isGrantedContentUri(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)) return;
        try {
            String mime = getContentResolver().getType(uri);
            if (mime != null && mime.startsWith("image/")) accepted.add(uri);
        } catch (RuntimeException ignored) {}
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == CHOOSE_IMAGE) {
            ValueCallback<Uri[]> callback = pendingUpload;
            pendingUpload = null;
            if (callback == null) return;
            List<Uri> accepted = new ArrayList<>();
            if (resultCode == RESULT_OK && data != null && web != null
                    && UrlPolicy.trusted(web.getUrl())) {
                if (data.getClipData() != null) {
                    for (int i = 0; i < Math.min(20, data.getClipData().getItemCount()); i++)
                        addImage(accepted, data.getClipData().getItemAt(i).getUri());
                } else addImage(accepted, data.getData());
            }
            if (resultCode == RESULT_OK && accepted.isEmpty()) toast("No valid image was selected.");
            callback.onReceiveValue(accepted.isEmpty() ? null : accepted.toArray(new Uri[0]));
        } else if (requestCode == SAVE_CSV) {
            byte[] bytes = pendingCsv;
            pendingCsv = null;
            Uri destination = data == null ? null : data.getData();
            if (resultCode != RESULT_OK || bytes == null
                    || !isGrantedContentUri(destination, Intent.FLAG_GRANT_WRITE_URI_PERMISSION)) return;
            new Thread(() -> {
                try (OutputStream output = getContentResolver().openOutputStream(destination, "wt")) {
                    if (output == null) throw new IllegalStateException("No output stream");
                    output.write(bytes);
                    output.flush();
                    runOnUiThread(() -> toast("CSV saved."));
                } catch (Exception e) {
                    runOnUiThread(() -> toast("Could not save the CSV."));
                }
            }, "FitBroCsvSave").start();
        }
    }

    @Override public void onBackPressed() {
        if (failed) {
            load(UrlPolicy.LOGIN_START);
        } else if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putBoolean("fitbroLoginStartPending", loginStartPending);
        if (web != null) web.saveState(outState);
    }

    @Override protected void onPause() {
        if (web != null) web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override protected void onDestroy() {
        cancelUpload();
        pendingCsv = null;
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}

