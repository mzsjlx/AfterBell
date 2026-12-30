package cn.afterbell.trial;

// The connection screen cannot be used as a general URL bar. Both ports belong to
// local fixtures and the WebView never receives a URL supplied via an Intent.
final class TrialOrigin {
    static final String SETUP = "https://appassets.androidplatform.net";
    static final String START = SETUP + "/start/";
    static final String USB = "http://127.0.0.1:5174";
    static final String CHANGE = "/__afterbell/connection";
    final String base;

    private TrialOrigin(String base) { this.base = base; }

    static TrialOrigin connect(String url) {
        if (url == null || !url.startsWith(START)) return null;
        String host = url.substring(START.length());
        if (host.equals("usb")) return new TrialOrigin(USB);
        String[] parts = host.split("\\.", -1);
        if (parts.length != 4) return null;
        for (String part : parts) {
            if (!part.matches("0|[1-9][0-9]{0,2}") || Integer.parseInt(part) > 255) return null;
        }
        int second = Integer.parseInt(parts[1]);
        if (parts[0].equals("10") || (parts[0].equals("192") && second == 168)
                || (parts[0].equals("172") && second >= 16 && second <= 31)) {
            return new TrialOrigin("http://" + host + ":5184");
        }
        return null;
    }

    static String asset(String base, String url, String method, boolean main) {
        if (!url.startsWith(base + "/") || !"GET".equals(method)) return null;
        String path = url.substring(base.length() + 1);
        if (main) return path.isEmpty() ? (SETUP.equals(base) ? "connection.html" : "online.html") : null;
        if (SETUP.equals(base)) {
            if (path.matches("connection\\.(js|css)|bell\\.svg|hero\\.webp")) return path;
        } else if (path.matches("files\\.js|assets/[A-Za-z0-9_-]+\\.(js|css|webp|png|svg|woff2)")) {
            return path;
        }
        return null;
    }

    static boolean api(String base, String url, String method, boolean main) {
        if (main || SETUP.equals(base) || !url.startsWith(base + "/")) return false;
        String path = url.substring(base.length());
        if ("GET".equals(method)) return path.matches("/health/(ready|live)|/auth/(sessions|me)");
        return "POST".equals(method) && path.matches("/(auth(/privacy)?|academic|lessons|materials|grades|papers|community|agent)/[a-z_-]+");
    }
}
