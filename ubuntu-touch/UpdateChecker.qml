import QtQuick 2.12
import "UpdateCore.js" as Core

Item {
    id: checker
    visible: false
    property string stateText: "Проверка ещё не выполнялась"
    property string phase: "idle"
    property string downloadUrl: ""
    property string checksum: ""
    property int installedBuild: 0
    property var activeRequest: null
    signal finished()

    function finish(phaseName, message) {
        timeoutTimer.stop()
        phase = phaseName
        stateText = message
        activeRequest = null
        finished()
    }
    function check() {
        if (phase === "checking") return
        downloadUrl = ""
        checksum = ""
        phase = "checking"
        stateText = "Проверяем обновления…"
        var request = new XMLHttpRequest()
        activeRequest = request
        request.onreadystatechange = function() {
            if (request !== checker.activeRequest || request.readyState !== 4) return
            if (request.status !== 200) {
                checker.finish("error", "Не удалось проверить обновления. Проверьте интернет или повторите позже.")
                return
            }
            try {
                var release = Core.parseRelease(request.responseText, checker.installedBuild)
                if (release.available) {
                    checker.downloadUrl = release.url
                    checker.checksum = release.sha256
                    checker.finish("available", "Доступна версия " + release.version + ", сборка " + release.build + ".")
                } else {
                    checker.finish("current", "Установлена актуальная версия.")
                }
            } catch (e) {
                checker.finish("error", "Не удалось прочитать описание релиза. Повторите позже.")
            }
        }
        try {
            request.open("GET", "https://github.com/wadi-li/recipes/releases/latest/download/update.json?time=" + Date.now())
            timeoutTimer.start()
            request.send()
        } catch (e) {
            finish("error", "Не удалось подключиться к GitHub.")
        }
    }
    Timer {
        id: timeoutTimer
        interval: 25000
        onTriggered: {
            var request = checker.activeRequest
            checker.activeRequest = null
            if (request) request.abort()
            checker.finish("error", "Время ожидания истекло. Проверьте интернет.")
        }
    }
}
