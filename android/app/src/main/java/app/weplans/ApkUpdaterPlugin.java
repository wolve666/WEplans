package app.weplans;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Aggiornamenti interni all'app.
 * REGOLA: l'APK vive SOLO nella cache privata (cacheDir/update/), un file alla volta.
 * Mai cartella Download, mai storage pubblico. Il file parziale si cancella se il download fallisce,
 * e all'avvio l'APK viene cancellato se la versione installata e' gia' uguale o superiore.
 */
@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private File updateDir() { return new File(getContext().getCacheDir(), "update"); }
    private File apkFile() { return new File(updateDir(), "update.apk"); }

    private void wipeDir() {
        File dir = updateDir();
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
    }

    private long installedVersionCode() throws Exception {
        PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
        return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
    }

    /** Chiamata all'avvio: toglie dalla cache gli APK gia' installati, vecchi o rovinati. */
    @PluginMethod
    public void cleanup(PluginCall call) {
        int removed = 0;
        try {
            File apk = apkFile();
            File[] files = updateDir().listFiles();
            if (files != null) for (File f : files) {
                if (!f.equals(apk)) { if (f.delete()) removed++; }
            }
            if (apk.exists()) {
                PackageInfo pi = getContext().getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
                long cached = pi == null ? -1 : (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
                if (cached <= installedVersionCode()) { if (apk.delete()) removed++; }
            }
        } catch (Exception e) {
            wipeDir();
        }
        JSObject r = new JSObject();
        r.put("removed", removed);
        call.resolve(r);
    }

    @PluginMethod
    public void downloadAndInstall(final PluginCall call) {
        final String url = call.getString("url");
        if (url == null || url.isEmpty()) { call.reject("url mancante"); return; }
        new Thread(() -> {
            HttpURLConnection conn = null;
            File apk = apkFile();
            try {
                File dir = updateDir();
                if (dir.exists()) wipeDir(); // il nuovo download cancella il precedente
                dir.mkdirs();

                String current = url;
                for (int i = 0; i < 6; i++) { // segue i redirect (es. GitHub Releases)
                    conn = (HttpURLConnection) new URL(current).openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(30000);
                    int code = conn.getResponseCode();
                    if (code >= 300 && code < 400) { current = new URL(new URL(current), conn.getHeaderField("Location")).toString(); conn.disconnect(); continue; }
                    if (code != 200) throw new Exception("HTTP " + code);
                    break;
                }
                long total = conn.getContentLengthLong();
                try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(apk)) {
                    byte[] buf = new byte[64 * 1024];
                    long done = 0; int n; int lastPct = -1;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        done += n;
                        int pct = total > 0 ? (int) (done * 100 / total) : 0;
                        if (pct != lastPct) {
                            lastPct = pct;
                            JSObject ev = new JSObject();
                            ev.put("percent", pct); ev.put("done", done); ev.put("total", total);
                            notifyListeners("progress", ev);
                        }
                    }
                }
                if (total > 0 && apk.length() != total) throw new Exception("download incompleto");
                getActivity().runOnUiThread(() -> {
                    // Senza il permesso "installa app sconosciute" apro prima le impostazioni:
                    // l'installatore parte solo quando l'utente torna con il permesso dato.
                    if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
                        Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                        startActivityForResult(call, s, "afterPermission");
                        return;
                    }
                    launchInstaller(call);
                });
            } catch (Exception e) {
                apk.delete(); // niente file parziali lasciati in giro
                call.reject(e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @ActivityCallback
    private void afterPermission(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
            apkFile().delete();
            call.reject("permesso");
            return;
        }
        launchInstaller(call);
    }

    private void launchInstaller(PluginCall call) {
        try {
            File apk = apkFile();
            if (!apk.exists()) { call.reject("file mancante"); return; }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }
}
