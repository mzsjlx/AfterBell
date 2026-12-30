package cn.afterbell.trial;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient.FileChooserParams;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

/** One system document picker per page. No storage permissions or persistent URI grants. */
final class DocumentFiles {
    private static final int LIMIT = 12 * 1024 * 1024; // Same limit as material-upload.ts.
    private static final int CHUNK = 48 * 1024;
    private final Activity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable timeout = () -> finish("文件传输超时，请重试。");
    private WebMessagePort port;
    private ValueCallback<Uri[]> chooser;
    private int maxFiles;
    private static int sequence; // UI thread only, survives WebView replacement.
    private int request;
    private byte[] bytes;
    private int offset;
    private String name;

    DocumentFiles(Activity activity) {
        this.activity = activity;
    }

    void attach(WebView web, Uri origin) {
        close();
        if (origin == null || origin.getHost() == null || origin.getUserInfo() != null ||
                !("https".equals(origin.getScheme()) || "http".equals(origin.getScheme()))) return;
        WebMessagePort[] channel = web.createWebMessageChannel();
        WebMessagePort bound = channel[0];
        port = bound;
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort sender, WebMessage message) {
                // Some providers pass a different Java wrapper for the same port.
                if (bound == port) receive(message.getData());
            }
        });
        web.postWebMessage(new WebMessage("afterbell:files:v1", new WebMessagePort[]{channel[1]}), origin);
    }

    private static String mime(String ext) {
        switch (ext) {
            case "csv": return "text/csv";
            case "tsv": return "text/tab-separated-values";
            case "md": return "text/markdown";
            case "docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "pptx": return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
            case "xlsx": return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            default: return MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        }
    }

    boolean choose(ValueCallback<Uri[]> callback, FileChooserParams params) {
        int mode = params.getMode();
        if (port == null || chooser != null || bytes != null ||
                (mode != FileChooserParams.MODE_OPEN && mode != FileChooserParams.MODE_OPEN_MULTIPLE)) {
            callback.onReceiveValue(null);
            toast("请稍后重新选择文件。");
            return true;
        }
        chooser = callback;
        maxFiles = mode == FileChooserParams.MODE_OPEN_MULTIPLE ? 6 : 1;
        Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, maxFiles > 1);
        Set<String> types = new LinkedHashSet<>();
        String[] accepted = params.getAcceptTypes();
        if (accepted == null) accepted = new String[0];
        for (String group : accepted) {
            if (group == null) continue;
            for (String type : group.split(",")) {
                type = type.trim().toLowerCase(Locale.ROOT);
                if (type.startsWith(".")) type = mime(type.substring(1));
                if (type != null && type.contains("/")) types.add(type);
            }
        }
        if (!types.isEmpty()) open.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
        try {
            launch(open);
        } catch (RuntimeException e) {
            completeChoice(null);
            toast("无法打开系统文件选择器。");
        }
        return true;
    }

    private void launch(Intent intent) {
        // Ignore a stale result after navigation, including a cancelled chooser.
        request = 0x5000 + (++sequence & 0xfff);
        activity.startActivityForResult(intent, request);
    }

    private boolean granted(Uri uri, int permission) {
        return uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null &&
                activity.checkUriPermission(uri, Process.myPid(), Process.myUid(), permission)
                        == PackageManager.PERMISSION_GRANTED;
    }

    private Uri[] selected(Intent data) {
        ClipData clip = data.getClipData();
        int count = clip == null ? 1 : clip.getItemCount();
        if (count == 0 || count > maxFiles) return null;
        Uri[] result = new Uri[count];
        for (int i = 0; i < count; i++) {
            Uri uri = clip == null ? data.getData() : clip.getItemAt(i).getUri();
            if (!granted(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)) return null;
            result[i] = uri;
        }
        return result;
    }

    private void completeChoice(Uri[] uris) {
        ValueCallback<Uri[]> callback = chooser;
        chooser = null;
        request = 0;
        if (callback != null) callback.onReceiveValue(uris);
    }

    void result(int requestCode, int resultCode, Intent data) {
        if (request == 0 || requestCode != request) return;
        request = 0;
        boolean ok = resultCode == Activity.RESULT_OK && data != null;
        if (chooser != null) {
            Uri[] uris = null;
            if (ok) {
                try { uris = selected(data); } catch (RuntimeException ignored) { }
                if (uris == null) toast("无法读取所选文件，请重新选择。");
            }
            completeChoice(uris);
            return;
        }
        if (!ok) {
            finish(null);
            return;
        }
        try {
            Uri uri = data.getData();
            if (granted(uri, Intent.FLAG_GRANT_WRITE_URI_PERMISSION)) {
                byte[] content = bytes;
                new Thread(() -> write(uri, content), "AfterBell-save").start();
                return;
            }
        } catch (RuntimeException ignored) { }
        finish("无法写入这个位置，请重新选择。");
    }

    // Only write after the complete file and a user-selected destination are available.
    private void write(Uri uri, byte[] content) {
        String status;
        try (OutputStream out = activity.getContentResolver().openOutputStream(uri, "w")) {
            if (out == null) throw new IOException();
            out.write(content);
            status = "文件已保存。";
        } catch (IOException | RuntimeException e) {
            status = "文件保存失败，请检查可用空间或更换位置。";
        }
        String message = status;
        main.post(() -> {
            if (bytes == content) finish(message);
        });
    }

    // Acknowledge one bounded chunk at a time. Do not expose a general JavaScript interface.
    private void receive(String data) {
        if (chooser != null) {
            toast("请先完成文件选择。");
            reply("end");
            return;
        }
        if (request != 0 || (bytes != null && offset == bytes.length)) return;
        main.removeCallbacks(timeout);
        try {
            if (bytes == null) {
                if (data == null || data.length() > 2048) throw new IllegalArgumentException();
                JSONObject file = new JSONObject(data);
                long size = file.getLong("size");
                if (size > LIMIT) {
                    finish("单个文件不能超过 12 MiB。");
                    return;
                }
                name = file.getString("name").replaceAll("[\\p{Cc}\\p{Cf}\\\\/:*?\"<>|]", "_").trim();
                if (size <= 0 || name.length() > 240 ||
                        !name.matches("(?i).+\\.(csv|txt|md|png|jpe?g|pdf|docx|pptx|xlsx)")) {
                    throw new IllegalArgumentException();
                }
                bytes = new byte[(int) size];
                offset = 0;
            } else {
                int expected = Math.min(CHUNK, bytes.length - offset);
                if (data == null || data.length() != 4 * ((expected + 2) / 3)) throw new IllegalArgumentException();
                byte[] part = Base64.decode(data, Base64.NO_WRAP);
                if (part.length != expected) throw new IllegalArgumentException();
                System.arraycopy(part, 0, bytes, offset, expected);
                offset += expected;
            }
            if (offset < bytes.length) {
                main.postDelayed(timeout, 30000);
                reply("next");
            } else {
                String type = mime(name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT));
                launch(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION).putExtra(Intent.EXTRA_TITLE, name)
                        .setType(type == null ? "application/octet-stream" : type));
            }
        } catch (JSONException | RuntimeException e) {
            finish("无法保存文件，请重试。");
        }
    }

    private void toast(String message) {
        Toast.makeText(activity, message, Toast.LENGTH_SHORT).show();
    }

    private void reply(String value) {
        try {
            if (port != null) port.postMessage(new WebMessage(value));
        } catch (IllegalStateException e) {
            close();
        }
    }

    private void finish(String message) {
        main.removeCallbacks(timeout);
        request = 0;
        bytes = null;
        name = null;
        if (message != null) toast(message);
        reply("end");
    }

    void close() {
        main.removeCallbacks(timeout);
        WebMessagePort previous = port;
        port = null;
        if (previous != null) {
            try { previous.close(); } catch (IllegalStateException ignored) { }
        }
        bytes = null;
        name = null;
        completeChoice(null);
    }
}
