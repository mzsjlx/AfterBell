package cn.afterbell.trial;

public final class TrialOriginTest {
    private static int checked;

    private static void expect(boolean ok) {
        ++checked;
        if (!ok) throw new AssertionError("Origin rule " + checked);
    }

    public static void main(String[] args) {
        String start = TrialOrigin.START;
        for (String host : new String[]{"10.0.0.1", "172.16.0.8", "172.31.255.44", "192.168.137.1"}) {
            expect(TrialOrigin.connect(start + host).base.equals("http://" + host + ":5184"));
        }
        for (String host : new String[]{"", "127.0.0.1", "localhost", "192.168.1.01", "10.0.1",
                "10.0.1.256", "192.168.1.1:3100", "172.15.0.1", "172.32.0.1", "8.8.8.8", "usb#1",
                "10.0.0.1@other", "10.0.0.1/../", "10.0.0.1?", "10.0.0.1%2f", "file:///foo"}) {
            expect(TrialOrigin.connect(start + host) == null);
        }
        expect(TrialOrigin.connect("https://other/start/usb") == null);
        String usb = TrialOrigin.connect(start + "usb").base;
        String setup = TrialOrigin.SETUP;
        expect(usb.equals("http://127.0.0.1:5174"));
        expect("connection.html".equals(TrialOrigin.asset(setup, setup + "/", "GET", true)));
        expect("online.html".equals(TrialOrigin.asset(usb, usb + "/", "GET", true)));
        expect("assets/online-a_1.js".equals(TrialOrigin.asset(usb, usb + "/assets/online-a_1.js", "GET", false)));
        for (String name : new String[]{"sun-icons-Q_1.png", "sun-poses-b1.webp", "sun-student-C1.webp", "sun-teacher-d4.webp"}) {
            String path = "assets/" + name;
            expect(path.equals(TrialOrigin.asset(usb, usb + "/" + path, "GET", false)));
        }
        expect(TrialOrigin.asset(usb, usb + "/assets/../online.html", "GET", false) == null);
        expect(TrialOrigin.asset(usb, usb + "/assets/file.js", "GET", true) == null);
        expect(TrialOrigin.asset(usb, usb + "/assets/file.js", "POST", false) == null);
        expect(TrialOrigin.asset(usb, setup + "/connection.js", "GET", false) == null);
        expect(TrialOrigin.api(usb, usb + "/health/ready", "GET", false));
        expect(TrialOrigin.api(usb, usb + "/auth/privacy/choice", "POST", false));
        expect(TrialOrigin.api(usb, usb + "/lessons/check-in", "POST", false));
        for (String action : new String[]{"create", "edit", "invite", "enroll", "drop"}) {
            expect(TrialOrigin.api(usb, usb + "/academic/" + action, "POST", false));
            expect(!TrialOrigin.api(usb, usb + "/academic/" + action, "GET", false));
        }
        expect(!TrialOrigin.api(usb, usb + "/lessons/check-in", "GET", false));
        expect(!TrialOrigin.api(usb, usb + "/auth/me", "GET", true));
        expect(!TrialOrigin.api(setup, setup + "/auth/me", "GET", false));
        expect(!TrialOrigin.api(usb, usb + "9/auth/password", "POST", false));
        expect(!TrialOrigin.api(usb, usb + "/__browser-inbox", "POST", false));
        expect(!TrialOrigin.api(usb, usb + "/auth/me?query", "GET", false));
        System.out.println("Android origin and routing rules: " + checked + " passed");
    }
}
