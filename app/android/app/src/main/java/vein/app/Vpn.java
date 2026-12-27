// Runs the node, and does for it what only an app can do: it makes the interface, says what is around the phone, and looks up names.
// node/phone/phone.blood and phone_fitter.blood are the other side.
package vein.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.RouteInfo;
import android.net.VpnService;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.provider.Settings;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class Vpn extends VpnService {
    private static final String STOP = "vein.app.STOP", CHANNEL = "on";
    private static final int NOTE = 1;
    /** Flags of an address in Linux that say that it does not last: temporary, deprecated and tentative. */
    private static final int PASSING = 0x01 | 0x20 | 0x40;
    /** After so much sleep the ways to others are most likely gone. */
    private static final long NAP = 15_000;

    /** Whether there is a node, or will be in a moment. */
    static volatile boolean on;
    /** Why the last one ended by itself, or empty. */
    static volatile String trouble = "";

    private ParcelFileDescriptor line, tunnel;
    private volatile boolean stopping;
    private JSONObject around;
    /** How long the phone had slept in all when the node last heard of it. */
    private long slept;

    static void start(Context c) {
        keep(c, true);
        c.startForegroundService(new Intent(c, Vpn.class));
    }

    /** Starts it, and says from now on that it is there. */
    static void begin(Context c) {
        on = true;
        trouble = "";
        start(c);
    }

    static void stop(Context c) {
        keep(c, false);
        if (on) c.startService(new Intent(c, Vpn.class).setAction(STOP));
    }

    /** Whether the user wants it on, also after a restart. */
    static boolean wanted(Context c) { return c.getSharedPreferences("vein", MODE_PRIVATE).getBoolean("on", false); }

    private static void keep(Context c, boolean yes) { c.getSharedPreferences("vein", MODE_PRIVATE).edit().putBoolean("on", yes).apply(); }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent != null && STOP.equals(intent.getAction())) {
            keep(this, false);
            end();
            return START_NOT_STICKY;
        }
        // Android starts this one itself if the user has made Vein the VPN that is always on.
        keep(this, true);
        show();
        // The user has to have agreed. Somebody else may have the place now.
        if (prepare(this) != null) {
            trouble = "Another app is the VPN of this phone, or Vein does not have your permission to be it.";
            end();
            return START_NOT_STICKY;
        }
        if (line == null) begin();
        return START_STICKY;
    }

    /** Another VPN took over, or the user has put this one out. */
    @Override public void onRevoke() {
        trouble = "Android turned Vein off, because another VPN is on or you turned Vein off in the settings.";
        keep(this, false);
        end();
    }

    @Override public void onDestroy() {
        end();
        super.onDestroy();
    }

    // ---- The node ----

    private void begin() {
        try {
            File folder = Node.folder(this);
            folder.mkdirs();
            keepLog(new File(folder, "vein.log"));
            ParcelFileDescriptor[] a = ParcelFileDescriptor.createReliableSocketPair(), b = ParcelFileDescriptor.createReliableSocketPair();
            line = a[0];
            tunnel = b[0];
            String name = Settings.Global.getString(getContentResolver(), Settings.Global.DEVICE_NAME);
            Node.write(line, new JSONObject().put("dir", folder.getPath()).put("words", new JSONArray().put("up")).put("tunnel", b[1].getFd())
                .put("name", name == null || name.isEmpty() ? Build.MODEL : name).put("system", "Android"));
            on = true;
            trouble = "";
            stopping = false;
            new Thread(() -> {
                int code = Node.run(a[1].getFd());
                Node.close(a[1]);
                Node.close(b[1]);
                ended(code);
            }, "node").start();
            ParcelFileDescriptor forTunnels = tunnel, forNames = line;
            new Thread(() -> listen(forTunnels, this::make), "tunnel").start();
            new Thread(() -> listen(forNames, this::find), "names").start();
        } catch (IOException | JSONException e) {
            trouble = "Vein could not start: " + e.getMessage();
            end();
            return;
        }
        ConnectivityManager c = getSystemService(ConnectivityManager.class);
        // The best network below the tunnel. As the default one Android gives us our own tunnel, although this app is kept out of it.
        NetworkRequest below = new NetworkRequest.Builder().addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN).build();
        if (Build.VERSION.SDK_INT >= 31) c.registerBestMatchingNetworkCallback(below, nets, new Handler(Looper.getMainLooper()));
        else c.requestNetwork(below, nets, new Handler(Looper.getMainLooper()));
        registerReceiver(awake, new IntentFilter(Intent.ACTION_SCREEN_ON));
    }

    /** The node has ended, on its own thread. */
    private void ended(int code) {
        if (code == Node.BROKEN) {
            // Nobody knows what is left in memory. Android starts the service again, with a new process.
            android.util.Log.e("vein", "the node broke off");
            android.os.Process.killProcess(android.os.Process.myPid());
        }
        if (stopping) return;
        trouble = "Vein stopped unexpectedly. The log says why.";
        getMainExecutor().execute(this::end);
    }

    private void end() {
        stopping = true;
        if (line != null) {
            getSystemService(ConnectivityManager.class).unregisterNetworkCallback(nets);
            unregisterReceiver(awake);
            // That is how the node hears that it is to stop. It then closes the interface.
            hangUp(line);
            hangUp(tunnel);
            line = null;
            tunnel = null;
        }
        around = null;
        on = false;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    /** Closes a socket that a thread of ours may be reading, which would not wake up from a close alone. */
    private static void hangUp(ParcelFileDescriptor fd) {
        try { Os.shutdown(fd.getFileDescriptor(), OsConstants.SHUT_RDWR); } catch (ErrnoException e) { /* The node was faster. */ }
        Node.close(fd);
    }

    /** What the node writes for its log goes nowhere in an app, so it goes into the file that it looks after itself. */
    private static void keepLog(File file) throws IOException {
        try {
            FileDescriptor fd = Os.open(file.getPath(), OsConstants.O_WRONLY | OsConstants.O_CREAT | OsConstants.O_APPEND, 0600);
            Os.dup2(fd, 2);
            Os.close(fd);
        } catch (ErrnoException e) { throw new IOException(e); }
    }

    // ---- What the node asks for ----

    private interface Wish { JSONObject answer(JSONObject wish) throws JSONException; }

    private void listen(ParcelFileDescriptor from, Wish wish) {
        try (BufferedReader lines = new BufferedReader(new InputStreamReader(new FileInputStream(from.getFileDescriptor()), StandardCharsets.UTF_8))) {
            for (String text; (text = lines.readLine()) != null; ) {
                JSONObject answer = wish.answer(new JSONObject(text));
                synchronized (from) { Node.write(from, answer); }
            }
        } catch (IOException | JSONException e) { /* The node has ended, and somebody else says why. */ }
    }

    /** Makes the interface that has all networks in it, in place of the one before. */
    private JSONObject make(JSONObject wish) throws JSONException {
        JSONObject answer = new JSONObject().put("number", wish.getLong("number"));
        JSONArray addresses = wish.getJSONArray("addresses"), routes = wish.getJSONArray("routes"), names = wish.getJSONArray("names"), domains = wish.getJSONArray("domains");
        if (addresses.length() == 0) return answer.put("fd", -1);
        if (stopping) return answer.put("problem", "Vein is stopping");
        try {
            Builder b = new Builder().setSession("Vein").setMtu(wish.getInt("mtu")).setBlocking(false).setConfigureIntent(open(this))
                // What is not for our networks goes on as if there were no VPN.
                .allowFamily(OsConstants.AF_INET).allowFamily(OsConstants.AF_INET6)
                // The packets of the node itself must never go into its own tunnel.
                .addDisallowedApplication(getPackageName());
            for (int i = 0; i < addresses.length(); i++) { String[] a = addresses.getString(i).split("/"); b.addAddress(a[0], Integer.parseInt(a[1])); }
            for (int i = 0; i < routes.length(); i++) { String[] r = routes.getString(i).split("/"); b.addRoute(r[0], Integer.parseInt(r[1])); }
            for (int i = 0; i < names.length(); i++) b.addDnsServer(names.getString(i));
            for (int i = 0; i < domains.length(); i++) b.addSearchDomain(domains.getString(i));
            // It costs what the network below costs.
            if (Build.VERSION.SDK_INT >= 29) b.setMetered(false);
            ParcelFileDescriptor made = b.establish();
            if (made == null) return answer.put("problem", "Android does not let Vein be the VPN of this phone. Turn Vein off and on again");
            return answer.put("fd", made.detachFd());
        } catch (IllegalArgumentException | IllegalStateException | SecurityException | PackageManager.NameNotFoundException e) {
            return answer.put("problem", "Android refused to set up the VPN: " + e.getMessage());
        }
    }

    /** Looks up a host. This goes around the tunnel, as everything of this app. */
    private JSONObject find(JSONObject wish) throws JSONException {
        String host = wish.getString("find");
        JSONArray found = new JSONArray();
        try { for (InetAddress a : InetAddress.getAllByName(host)) found.put(a.getHostAddress()); } catch (UnknownHostException e) { /* None, then. */ }
        return new JSONObject().put("found", new JSONObject().put("host", host).put("addresses", found));
    }

    // ---- What is around the phone ----

    private final ConnectivityManager.NetworkCallback nets = new ConnectivityManager.NetworkCallback() {
        private Network last;

        @Override public void onAvailable(Network n) { last = n; }

        @Override public void onLinkPropertiesChanged(Network n, LinkProperties p) {
            if (!n.equals(last)) return;
            JSONArray addresses = new JSONArray(), gateways = new JSONArray(), names = new JSONArray();
            for (LinkAddress a : p.getLinkAddresses()) if ((a.getFlags() & PASSING) == 0) addresses.put(plain(a.getAddress()) + "/" + a.getPrefixLength());
            for (RouteInfo r : p.getRoutes()) if (r.isDefaultRoute() && r.getGateway() != null && !r.getGateway().isAnyLocalAddress()) gateways.put(plain(r.getGateway()));
            for (InetAddress a : p.getDnsServers()) names.put(plain(a));
            String provider = p.getPrivateDnsServerName();
            try { tell(new JSONObject().put("addresses", addresses).put("gateways", gateways).put("names", names).put("provider", provider == null ? "" : provider)); } catch (JSONException e) { throw new AssertionError(e); }
        }

        @Override public void onLost(Network n) { if (n.equals(last)) tell(new JSONObject()); }
    };

    /** The address without the name of an interface. */
    private static String plain(InetAddress a) { return a.getHostAddress().split("%")[0]; }

    private final BroadcastReceiver awake = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            JSONObject last = around;
            if (last != null && sleep() - slept > NAP) tell(last);
        }
    };

    private static long sleep() { return SystemClock.elapsedRealtime() - SystemClock.uptimeMillis(); }

    private void tell(JSONObject what) {
        ParcelFileDescriptor to = line;
        around = what;
        slept = sleep();
        if (to == null) return;
        try {
            JSONObject news = new JSONObject().put("around", what);
            synchronized (to) { Node.write(to, news); }
        } catch (IOException | JSONException e) { /* It is on its way out. */ }
    }

    // ---- What the user sees while it runs ----

    static PendingIntent open(Context c) { return PendingIntent.getActivity(c, 0, new Intent(c, Main.class), PendingIntent.FLAG_IMMUTABLE); }

    private void show() {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Vein is on", NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        PendingIntent off = PendingIntent.getService(this, 1, new Intent(this, Vpn.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.sign).setContentTitle("Vein is on")
            .setContentText("Tap to see your networks").setContentIntent(open(this)).setOngoing(true).setShowWhen(false)
            .addAction(new Notification.Action.Builder(null, "Turn off", off).build()).build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(NOTE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED);
        else startForeground(NOTE, n);
    }
}
