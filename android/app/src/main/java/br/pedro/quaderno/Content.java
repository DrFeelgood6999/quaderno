package br.pedro.quaderno;

import android.content.Context;
import android.os.Environment;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** O conteúdo do curso (exercícios, páginas, livros) fica dentro do app, importado de Quaderno-conteudo.zip. */
class Content {
    interface Progress { void step(int done, int total, String name); }

    static File dir(Context c) { return new File(c.getFilesDir(), "conteudo"); }

    static boolean ready(Context c) {
        File d = dir(c);
        return new File(d, "data/percorso1.js").isFile() && new File(d, "data/workbooks.js").isFile() && new File(d, "pages").isDirectory();
    }

    static String version(Context c) {
        try { return new String(java.nio.file.Files.readAllBytes(new File(dir(c), "versao.txt").toPath()), "UTF-8").trim(); }
        catch (Exception e) { return ""; }
    }

    /** Procura o pacote em Download (até 6 níveis), o mais recente primeiro. */
    static File findZip() {
        File dl = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        List<File> found = new ArrayList<>();
        walk(dl, 0, found);
        File best = null;
        for (File f : found) if (best == null || f.lastModified() > best.lastModified()) best = f;
        return best;
    }
    private static void walk(File d, int depth, List<File> out) {
        if (d == null || depth > 6) return;
        File[] list = d.listFiles();
        if (list == null) return;
        for (File f : list) {
            String n = f.getName().toLowerCase();
            if (f.isDirectory()) { if (!n.startsWith(".")) walk(f, depth + 1, out); }
            else if (n.startsWith("quaderno-conteudo") && n.endsWith(".zip")) out.add(f);
        }
    }

    /** Descompacta numa pasta temporária e só troca o conteúdo antigo quando tudo deu certo. */
    static void importZip(Context c, InputStream raw, long totalBytes, Progress p) throws IOException {
        File tmp = new File(c.getFilesDir(), "conteudo-novo");
        deleteTree(tmp);
        tmp.mkdirs();
        int count = 0;
        byte[] buf = new byte[1 << 16];
        try (ZipInputStream zin = new ZipInputStream(new BufferedInputStream(raw, 1 << 16))) {
            ZipEntry e;
            while ((e = zin.getNextEntry()) != null) {
                String name = e.getName().replace('\\', '/');
                if (name.contains("..")) continue;
                File out = new File(tmp, name);
                if (e.isDirectory()) { out.mkdirs(); continue; }
                out.getParentFile().mkdirs();
                try (OutputStream os = new FileOutputStream(out)) {
                    int n;
                    while ((n = zin.read(buf)) > 0) os.write(buf, 0, n);
                }
                count++;
                if (p != null && count % 20 == 0) p.step(count, 0, name);
            }
        }
        if (!new File(tmp, "data/percorso1.js").isFile()) {
            deleteTree(tmp);
            throw new IOException("Esse arquivo não é o pacote de conteúdo do Quaderno.");
        }
        File cur = dir(c);
        File old = new File(c.getFilesDir(), "conteudo-velho");
        deleteTree(old);
        if (cur.exists() && !cur.renameTo(old)) deleteTree(cur);
        if (!tmp.renameTo(cur)) throw new IOException("Não consegui instalar o conteúdo.");
        deleteTree(old);
        if (p != null) p.step(count, count, "");
    }

    static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }
}
