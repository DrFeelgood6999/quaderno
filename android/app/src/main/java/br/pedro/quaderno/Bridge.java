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

import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashSet;
import java.util.Set;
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
        String bp = booksDir().getAbsolutePath();
        boolean allowed = f.isFile() && (f.getAbsolutePath().startsWith(cp) || f.getAbsolutePath().startsWith(bp) || (root != null && f.getAbsolutePath().startsWith(root.getAbsolutePath())));
        if (!allowed) return false;
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(FilesProvider.uriFor(f), "application/pdf");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try { act.startActivity(i); return true; } catch (ActivityNotFoundException e) { return false; }
    }
    @JavascriptInterface
    public boolean openBook(String name) {
        File f = bookFile(name);
        return f != null && openFile(f.getAbsolutePath());
    }

    // ───── Livros: Download/Quaderno/Livros (a estante do app no tablet) ─────
    File booksDir() {
        return new File(new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Quaderno"), "Livros");
    }
    File bookFile(String name) {
        if (name == null || name.contains("/") || name.contains("\\") || name.startsWith(".")) return null;
        File a = new File(booksDir(), name);
        if (a.isFile()) return a;
        File b = new File(new File(Content.dir(act), "Livros"), name);
        return b.isFile() ? b : null;
    }
    /** Os livros que vieram no pacote de conteúdo passam para a estante uma vez só (se você remover, não voltam). */
    synchronized void seedBooks() {
        File src = new File(Content.dir(act), "Livros");
        File[] list = src.listFiles((d, n) -> n.toLowerCase().endsWith(".pdf"));
        if (list == null || list.length == 0) return;
        File dst = booksDir();
        dst.mkdirs();
        Set<String> seeded = new HashSet<>(prefs.getStringSet("seededBooks", new HashSet<>()));
        for (File f : list) {
            File t = new File(dst, f.getName());
            try {
                if (!seeded.contains(f.getName()) && !t.exists()) copy(new FileInputStream(f), t);
                seeded.add(f.getName());
                if (t.isFile() && t.length() == f.length()) f.delete(); // não guarda duas cópias de 70 MB
            } catch (Exception e) { /* fica no conteúdo do app e abre de lá */ }
        }
        prefs.edit().putStringSet("seededBooks", seeded).apply();
    }
    static void copy(InputStream in, File to) throws Exception {
        File tmp = new File(to.getPath() + ".parcial");
        try (InputStream i = in; OutputStream o = new FileOutputStream(tmp)) {
            byte[] buf = new byte[1 << 16]; int n;
            while ((n = i.read(buf)) > 0) o.write(buf, 0, n);
        }
        if (!tmp.renameTo(to)) { tmp.delete(); throw new Exception("Não consegui salvar " + to.getName()); }
    }
    File coverFile(File pdf) {
        File dir = new File(act.getCacheDir(), "capas"); dir.mkdirs();
        return new File(dir, Integer.toHexString((pdf.getAbsolutePath() + pdf.length() + "/" + pdf.lastModified()).hashCode()) + ".jpg");
    }
    @JavascriptInterface
    public String books() {
        if (hasFileAccess()) seedBooks();
        JSONArray arr = new JSONArray();
        Set<String> seen = new HashSet<>();
        for (File dir : new File[]{booksDir(), new File(Content.dir(act), "Livros")}) {
            File[] list = dir.listFiles((d, n) -> n.toLowerCase().endsWith(".pdf") && !n.startsWith("."));
            if (list == null) continue;
            for (File f : list) {
                if (!seen.add(f.getName())) continue;
                try {
                    JSONObject o = new JSONObject();
                    o.put("name", f.getName());
                    o.put("path", f.getAbsolutePath());
                    o.put("url", Uri.fromFile(f).toString());
                    o.put("size", f.length());
                    o.put("added", f.lastModified());
                    o.put("own", dir.equals(booksDir()));
                    File c = coverFile(f);
                    o.put("cover", c.isFile() ? Uri.fromFile(c).toString() + "?v=" + c.lastModified() : "");
                    o.put("pages", prefs.getInt("pages:" + f.getName(), 0));
                    arr.put(o);
                } catch (Exception e) { }
            }
        }
        return arr.toString();
    }
    @JavascriptInterface
    public String booksFolder() { return booksDir().getAbsolutePath(); }
    /** Desenha a capa (página 1) dos livros que ainda não têm, fora da tela, e avisa a página. */
    @JavascriptInterface
    public void makeCovers() {
        new Thread(() -> {
            boolean any = false;
            try {
                JSONArray arr = new JSONArray(books());
                for (int i = 0; i < arr.length(); i++) {
                    File f = new File(arr.getJSONObject(i).getString("path"));
                    File c = coverFile(f);
                    if (c.isFile()) continue;
                    try (ParcelFileDescriptor pfd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
                         PdfRenderer r = new PdfRenderer(pfd)) {
                        prefs.edit().putInt("pages:" + f.getName(), r.getPageCount()).apply();
                        try (PdfRenderer.Page pg = r.openPage(0)) {
                            int w = 420, hgt = Math.max(1, Math.round(w * (float) pg.getHeight() / pg.getWidth()));
                            Bitmap bmp = Bitmap.createBitmap(w, hgt, Bitmap.Config.ARGB_8888);
                            bmp.eraseColor(Color.WHITE);
                            pg.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                            try (FileOutputStream os = new FileOutputStream(c)) { bmp.compress(Bitmap.CompressFormat.JPEG, 82, os); }
                            bmp.recycle();
                            any = true;
                        }
                    } catch (Exception e) { /* PDF protegido ou com defeito: fica sem capa */ }
                }
            } catch (Exception e) { }
            if (any) act.js("window.__coversReady && window.__coversReady()");
        }).start();
    }
    @JavascriptInterface
    public void addBook() {
        act.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("application/pdf");
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            act.startActivityForResult(i, MainActivity.REQ_PDF);
        });
    }
    void onPdfsChosen(final Intent data) {
        new Thread(() -> {
            JSONArray added = new JSONArray();
            String err = "";
            java.util.List<Uri> uris = new java.util.ArrayList<>();
            if (data != null) {
                if (data.getClipData() != null) for (int k = 0; k < data.getClipData().getItemCount(); k++) uris.add(data.getClipData().getItemAt(k).getUri());
                else if (data.getData() != null) uris.add(data.getData());
            }
            File dir = booksDir(); dir.mkdirs();
            for (Uri u : uris) {
                try {
                    String name = displayName(u);
                    if (!name.toLowerCase().endsWith(".pdf")) name += ".pdf";
                    name = name.replaceAll("[\\\\/:*?\"<>|]", "_");
                    File t = new File(dir, name);
                    String base = name.substring(0, name.length() - 4);
                    for (int n = 2; t.exists(); n++) t = new File(dir, base + " (" + n + ").pdf");
                    copy(act.getContentResolver().openInputStream(u), t);
                    added.put(t.getName());
                } catch (Exception e) { err = e.getMessage() == null ? "Não consegui copiar o arquivo." : e.getMessage(); }
            }
            act.js("window.__booksAdded && window.__booksAdded(" + added + ", " + q(err) + ")");
        }).start();
    }
    String displayName(Uri u) {
        try (Cursor c = act.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) { String n = c.getString(0); if (n != null && !n.isEmpty()) return n; }
        } catch (Exception e) { }
        String last = u.getLastPathSegment();
        return last == null ? "Livro.pdf" : last.substring(last.lastIndexOf('/') + 1);
    }
    /** Tira o livro da estante (apaga a cópia em Download/Quaderno/Livros). */
    @JavascriptInterface
    public boolean removeBook(String name) {
        File f = bookFile(name);
        if (f == null) return false;
        Set<String> seeded = new HashSet<>(prefs.getStringSet("seededBooks", new HashSet<>()));
        seeded.add(name);
        prefs.edit().putStringSet("seededBooks", seeded).remove("pages:" + name).apply();
        coverFile(f).delete();
        return f.delete();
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
