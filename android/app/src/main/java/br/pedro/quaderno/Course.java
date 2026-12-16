package br.pedro.quaderno;

import android.net.Uri;
import android.os.Environment;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Lê a pasta do curso no tablet: Percorso N / Unità N / vídeos, igual ao app do PC. */
class Course {
    static String norm(String s) { return Normalizer.normalize(s, Normalizer.Form.NFC); }

    /** Procura em Download uma pasta que contenha "Percorso 1" (prefere a de nome "…Essenziale"). */
    static File autoFind() {
        File dl = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        List<File> hits = new ArrayList<>();
        search(dl, 0, hits);
        File best = null;
        for (File f : hits) {
            boolean ess = norm(f.getName()).toLowerCase().contains("essenziale");
            if (best == null || (ess && !norm(best.getName()).toLowerCase().contains("essenziale"))) best = f;
        }
        return best;
    }
    private static void search(File d, int depth, List<File> out) {
        if (d == null || depth > 7) return;
        File[] list = d.listFiles();
        if (list == null) return;
        for (File f : list) {
            if (!f.isDirectory() || f.getName().startsWith(".")) continue;
            if (norm(f.getName()).toLowerCase().matches("percorso\\s*1")) { out.add(d); return; }
        }
        for (File f : list) if (f.isDirectory() && !f.getName().startsWith(".")) search(f, depth + 1, out);
    }

    static double videoOrder(String name) {
        String n = norm(name).toLowerCase();
        Matcher m = Pattern.compile("(?:parte|v[ií]deos?)\\s*(\\d+)(?:\\s*parte\\s*(\\d+))?").matcher(n);
        if (m.find()) return Integer.parseInt(m.group(1)) + (m.group(2) != null ? Integer.parseInt(m.group(2)) / 10.0 : 0);
        Matcher last = Pattern.compile("(\\d+)(?!.*\\d)").matcher(n);
        return last.find() ? Integer.parseInt(last.group(1)) : 0;
    }

    static JSONArray videos(File dir) throws Exception {
        File[] files = dir.listFiles((d, n) -> n.toLowerCase().matches(".*\\.(mp4|m4v|webm|mov|mkv)$"));
        if (files == null) files = new File[0];
        List<File> l = new ArrayList<>(Arrays.asList(files));
        l.sort((a, b) -> Double.compare(videoOrder(a.getName()), videoOrder(b.getName())));
        JSONArray arr = new JSONArray();
        int i = 1;
        for (File f : l) {
            JSONObject v = new JSONObject();
            v.put("n", i++);
            v.put("name", norm(f.getName()).replaceAll("\\.[^.]+$", ""));
            v.put("url", Uri.fromFile(f).toString());
            arr.put(v);
        }
        return arr;
    }

    /** Mesmo formato que o scanAll() do app do PC. */
    static JSONObject scan(File root) throws Exception {
        JSONObject res = new JSONObject();
        if (root == null || !root.isDirectory()) { res.put("ok", false); res.put("reason", "not-found"); return res; }
        JSONObject percorsi = new JSONObject(), extra = new JSONObject();
        File[] dirs = root.listFiles();
        if (dirs == null) dirs = new File[0];
        Pattern pUnit = Pattern.compile("unit[aà]\\s*(\\d+)", Pattern.CASE_INSENSITIVE);
        for (File d : dirs) {
            if (!d.isDirectory()) continue;
            String name = norm(d.getName());
            Matcher pm = Pattern.compile("^percorso\\s*(\\d+)", Pattern.CASE_INSENSITIVE).matcher(name);
            if (pm.find()) {
                JSONObject units = new JSONObject();
                String workbook = null;
                File[] subs = d.listFiles();
                if (subs == null) subs = new File[0];
                for (File s : subs) {
                    String sn = norm(s.getName());
                    if (s.isFile() && sn.toLowerCase().endsWith(".pdf")) workbook = s.getAbsolutePath();
                    Matcher um = pUnit.matcher(sn);
                    if (s.isDirectory() && um.find()) units.put("Unità " + um.group(1), videos(s));
                }
                JSONObject pc = new JSONObject();
                pc.put("units", units);
                pc.put("workbook", workbook == null ? JSONObject.NULL : workbook);
                percorsi.put("Percorso " + pm.group(1), pc);
            } else {
                JSONArray v = videos(d);
                if (v.length() > 0) extra.put(name, v);
            }
        }
        res.put("ok", percorsi.length() > 0);
        res.put("root", root.getAbsolutePath());
        res.put("percorsi", percorsi);
        res.put("extra", extra);
        return res;
    }
}
