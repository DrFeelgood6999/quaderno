package br.pedro.quaderno;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Ponte entre a página (window.AndroidQuaderno) e o Android. */
public class Bridge {
    final MainActivity act;
    final SharedPreferences prefs;
    TextToSpeech tts;
    volatile boolean ttsOk = false;

    Bridge(MainActivity a) {
        act = a;
        prefs = a.getSharedPreferences("quaderno", 0);
        tts = new TextToSpeech(a, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(Locale.ITALY);
                ttsOk = r >= TextToSpeech.LANG_AVAILABLE;
            }
        });
    }
    void shutdown() { try { tts.shutdown(); } catch (Exception e) { } }

    static String q(String s) { return JSONObject.quote(s == null ? "" : s); }

    // ───── Permissão de arquivos ─────
    @JavascriptInterface
    public boolean hasFileAccess() {
        if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
        return act.checkSelfPermission(android.Manifest.permission.READ_EXTERNAL_STORAGE) == 0;
    }
    @JavascriptInterface
    public void askFileAccess() {
        act.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 30) {
                try {
                    act.startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + act.getPackageName())));
                } catch (ActivityNotFoundException e) {
                    act.startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
                }
            } else {
                act.requestPermissions(new String[]{android.Manifest.permission.READ_EXTERNAL_STORAGE, android.Manifest.permission.WRITE_EXTERNAL_STORAGE}, MainActivity.REQ_PERM);
            }
        });
    }

    // ───── Conteúdo do curso ─────
    @JavascriptInterface public boolean contentReady() { return Content.ready(act); }
    @JavascriptInterface public String contentVersion() { return Content.version(act); }
    @JavascriptInterface public String dataUrl() { return Uri.fromFile(Content.dir(act)).toString() + "/"; }
    @JavascriptInterface
    public String findContentZip() {
        File f = Content.findZip();
        return f == null ? "" : f.getAbsolutePath();
    }
    @JavascriptInterface
    public void importFound(final String path) {
        final File f = new File(path);
        runImport(() -> new FileInputStream(f), f.length());
    }
    @JavascriptInterface
    public void pickContentZip() {
        act.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/zip", "application/x-zip-compressed", "application/octet-stream"});
            act.startActivityForResult(i, MainActivity.REQ_ZIP);
        });
    }
    void onZipChosen(final Uri uri) {
        if (uri == null) { act.js("window.__importDone && window.__importDone(false, " + q("Nenhum arquivo escolhido.") + ")"); return; }
        runImport(() -> act.getContentResolver().openInputStream(uri), -1);
    }
    interface Opener { InputStream open() throws Exception; }
    private void runImport(final Opener op, final long size) {
        new Thread(() -> {
            try (InputStream in = op.open()) {
                Content.importZip(act, in, size, (done, total, name) -> act.js("window.__importProgress && window.__importProgress(" + done + ")"));
                act.js("window.__importDone && window.__importDone(true, '')");
            } catch (Exception e) {
                act.js("window.__importDone && window.__importDone(false, " + q(e.getMessage()) + ")");
            }
        }).start();
    }
    @JavascriptInterface
    public void openApp() { act.runOnUiThread(() -> act.web.loadUrl("file:///android_asset/www/index.html")); }
    @JavascriptInterface
    public void openSetup() { act.runOnUiThread(() -> act.web.loadUrl("file:///android_asset/www/setup.html")); }

    // ───── Pasta do curso (vídeos e PDFs) ─────
    File courseDir() {
        String p = prefs.getString("courseRoot", null);
        if (p != null && new File(p).isDirectory()) return new File(p);
        if (!hasFileAccess()) return null;
        File f = Course.autoFind();
        if (f != null) prefs.edit().putString("courseRoot", f.getAbsolutePath()).apply();
        return f;
    }
    @JavascriptInterface
    public String courseRoot() { File f = courseDir(); return f == null ? "" : f.getAbsolutePath(); }
    @JavascriptInterface
    public String scan() {
        try { return Course.scan(courseDir()).toString(); }
        catch (Exception e) { return "{\"ok\":false,\"reason\":\"error\"}"; }
    }
    @JavascriptInterface
    public void chooseRoot() {
        act.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            act.startActivityForResult(i, MainActivity.REQ_TREE);
        });
    }
    void onTreeChosen(Uri uri) {
        String path = null;
        if (uri != null) {
            try {
                String id = DocumentsContract.getTreeDocumentId(uri); // ex.: primary:Download/Received from PC/...
                int c = id.indexOf(':');
                String vol = id.substring(0, c), rest = id.substring(c + 1);
                File base = "primary".equalsIgnoreCase(vol) ? Environment.getExternalStorageDirectory() : new File("/storage/" + vol);
                File f = rest.isEmpty() ? base : new File(base, rest);
                if (f.isDirectory()) { path = f.getAbsolutePath(); prefs.edit().putString("courseRoot", path).apply(); }
            } catch (Exception e) { path = null; }
        }
        act.js("window.__rootChosen && window.__rootChosen(" + (path == null ? "null" : q(path)) + ")");
    }

    // ───── Abrir PDFs ─────
    @JavascriptInterface
    public boolean openFile(String path) {
        File f = new File(path == null ? "" : path);
        File root = courseDir();
        String cp = Content.dir(act).getAbsolutePath();
        boolean allowed = f.isFile() && (f.getAbsolutePath().startsWith(cp) || (root != null && f.getAbsolutePath().startsWith(root.getAbsolutePath())));
        if (!allowed) return false;
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(FilesProvider.uriFor(f), "application/pdf");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try { act.startActivity(i); return true; } catch (ActivityNotFoundException e) { return false; }
    }
    @JavascriptInterface
    public boolean openBook(String name) {
        if (name == null || name.contains("/") || name.contains("\\")) return false;
        return openFile(new File(new File(Content.dir(act), "Livros"), name).getAbsolutePath());
    }

    // ───── Voz em italiano ─────
    @JavascriptInterface public boolean ttsReady() { return ttsOk; }
    @JavascriptInterface
    public void speak(String text, float rate) {
        if (!ttsOk) return;
        tts.setSpeechRate(rate <= 0 ? 0.9f : rate);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "q");
    }
    @JavascriptInterface public void stopSpeaking() { try { tts.stop(); } catch (Exception e) { } }
    @JavascriptInterface
    public void installVoice() {
        act.runOnUiThread(() -> {
            try { act.startActivity(new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA)); }
            catch (Exception e) { try { act.startActivity(new Intent("com.android.settings.TTS_SETTINGS")); } catch (Exception e2) { } }
        });
    }

    // ───── Cópia de segurança do progresso (Download/Quaderno/progresso.json) ─────
    File backupFile() {
        return new File(new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Quaderno"), "progresso.json");
    }
    @JavascriptInterface
    public boolean backup(String json) {
        try {
            File f = backupFile();
            f.getParentFile().mkdirs();
            File tmp = new File(f.getPath() + ".tmp");
            try (FileOutputStream os = new FileOutputStream(tmp)) { os.write(json.getBytes(StandardCharsets.UTF_8)); }
            if (f.exists()) f.delete();
            return tmp.renameTo(f);
        } catch (Exception e) { return false; }
    }
    @JavascriptInterface
    public String readBackup() {
        try { return new String(java.nio.file.Files.readAllBytes(backupFile().toPath()), StandardCharsets.UTF_8); }
        catch (Exception e) { return ""; }
    }
    @JavascriptInterface public String backupPath() { return backupFile().getAbsolutePath(); }
}
