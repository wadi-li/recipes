package org.wadili.recipes;

import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.widget.Toast;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

final class GitHubUpdates {
    private static final String RELEASES = "https://github.com/wadi-li/recipes/releases/";
    private static final String APK_TYPE = "application/vnd.android.package-archive";
    private final MainActivity activity;
    private final DownloadManager downloads;
    private final SharedPreferences state;
    private boolean checking;

    GitHubUpdates(MainActivity activity) {
        this.activity = activity;
        downloads = activity.getSystemService(DownloadManager.class);
        state = activity.getSharedPreferences("github-updates", MainActivity.MODE_PRIVATE);
    }

    void checkOnLaunch() {
        if (System.currentTimeMillis() - state.getLong("checked", 0) >= 86400000L) check(false);
    }

    void check(boolean manual) {
        if (checking) return;
        checking = true;
        if (manual) toast("Проверка обновлений на GitHub…");
        new Thread(() -> {
            try {
                JSONObject metadata = readRelease();
                String version = metadata.getString("version");
                int build = metadata.getInt("build");
                if (!version.matches("[0-9]+\\.[0-9]+\\.[0-9]+") || build < 1) {
                    throw new IllegalArgumentException("Invalid release version");
                }
                android.content.pm.PackageInfo installed = activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
                long installedBuild = Build.VERSION.SDK_INT >= 28 ? installed.getLongVersionCode() : installed.versionCode;
                onMain(() -> {
                    state.edit().putLong("checked", System.currentTimeMillis()).apply();
                    if (build <= installedBuild) {
                        discardOlderDownload(installedBuild);
                        if (manual) toast("Установлена актуальная версия " + installed.versionName + " (сборка " + installedBuild + ").");
                    } else {
                        showUpdate(version, build);
                    }
                });
            } catch (Exception e) {
                onMain(() -> {
                    if (manual) toast("Не удалось проверить обновления. Проверьте подключение к интернету.");
                });
            }
        }, "recipes-update-check").start();
    }

    private JSONObject readRelease() throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection)
            new URL(RELEASES + "latest/download/update.json").openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(10000);
        try (InputStream in = connection.getInputStream();
             ByteArrayOutputStream data = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[1024];
            int size;
            while ((size = in.read(buffer)) != -1) {
                data.write(buffer, 0, size);
                if (data.size() > 16384) throw new IllegalArgumentException("Update descriptor too large");
            }
            return new JSONObject(new String(data.toByteArray(), StandardCharsets.UTF_8));
        } finally {
            connection.disconnect();
        }
    }

    private void onMain(Runnable result) {
        activity.runOnUiThread(() -> {
            checking = false;
            if (!activity.isFinishing() && !activity.isDestroyed()) result.run();
        });
    }

    private void showUpdate(String version, int build) {
        long id = state.getInt("build", 0) == build ? state.getLong("download", -1) : -1;
        int status = downloadStatus(id);
        AlertDialog.Builder dialog = new AlertDialog.Builder(activity)
            .setTitle("Книга рецептов " + version + " · сборка " + build)
            .setNeutralButton("Релиз на GitHub", (d, w) -> openRelease(version, build))
            .setNegativeButton("Закрыть", null);
        if (status == DownloadManager.STATUS_SUCCESSFUL) {
            dialog.setMessage("APK загружен. Подтвердите обновление в Android.")
                .setPositiveButton("Установить", (d, w) -> install(id, version, build));
        } else if (status == DownloadManager.STATUS_PENDING || status == DownloadManager.STATUS_RUNNING ||
                   status == DownloadManager.STATUS_PAUSED) {
            dialog.setMessage("APK загружается. Следить за загрузкой можно в уведомлениях Android.");
        } else {
            dialog.setMessage("Доступно обновление из официального релиза GitHub.")
                .setPositiveButton("Скачать APK", (d, w) -> download(version, build));
        }
        dialog.show();
    }

    private int downloadStatus(long id) {
        if (id < 0) return 0;
        try (Cursor cursor = downloads.query(new DownloadManager.Query().setFilterById(id))) {
            return cursor != null && cursor.moveToFirst()
                ? cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) : 0;
        }
    }

    private void download(String version, int build) {
        try {
            long old = state.getLong("download", -1);
            if (old >= 0) downloads.remove(old);
            String name = "recipes-" + version + "-build" + build + "-android.apk";
            Uri url = Uri.parse(RELEASES + "download/v" + version + "-build" + build + "/" + name);
            long id = downloads.enqueue(new DownloadManager.Request(url)
                .setTitle("Книга рецептов " + version)
                .setMimeType(APK_TYPE)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(activity, Environment.DIRECTORY_DOWNLOADS, name));
            state.edit().putLong("download", id).putInt("build", build).apply();
            toast("Загрузка началась. После завершения снова откройте «Проверить обновления» или нажмите уведомление.");
        } catch (RuntimeException e) {
            toast("Не удалось начать загрузку. Открываю страницу релиза.");
            openRelease(version, build);
        }
    }

    private void discardOlderDownload(long installedBuild) {
        long id = state.getLong("download", -1);
        if (id >= 0 && state.getInt("build", 0) <= installedBuild) {
            downloads.remove(id);
            state.edit().remove("download").remove("build").apply();
        }
    }

    private void install(long id, String version, int build) {
        Uri file = downloads.getUriForDownloadedFile(id);
        if (file == null) {
            toast("APK не найден. Проверьте обновления ещё раз.");
            return;
        }
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW)
                .setDataAndType(file, APK_TYPE)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (ActivityNotFoundException | SecurityException e) {
            toast("Android не открыл установщик. APK можно скачать со страницы релиза.");
            openRelease(version, build);
        }
    }

    private void openRelease(String version, int build) {
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(RELEASES + "tag/v" + version + "-build" + build)));
        } catch (ActivityNotFoundException e) {
            toast("Браузер недоступен.");
        }
    }

    private void toast(String text) {
        Toast.makeText(activity, text, Toast.LENGTH_LONG).show();
    }
}
