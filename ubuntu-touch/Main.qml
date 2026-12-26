import QtQuick 2.12
import QtQuick.Controls 2.12
import QtQuick.Layouts 1.12
import Qt.labs.settings 1.0
import QtWebEngine 1.10
import "BuildInfo.js" as BuildInfo
import "Sha256.js" as Hash

ApplicationWindow {
    id: app
    visible: true
    width: 480
    height: 800
    title: "❧ Книга рецептов ❧"
    property int fontSize: 16
    readonly property int defaultFontSize: 16
    readonly property string siteRoot: Qt.resolvedUrl("site/").toString()
    property bool savedNotice: false
    property string downloadedPath: ""
    property string transferState: "idle"
    property string transferMessage: ""
    property var verificationRequest: null

    function fileUrl(path) {
        return path.indexOf("file:") === 0 ? path :
               "file://" + path.split("/").map(encodeURIComponent).join("/")
    }
    function verificationFailed() {
        verificationTimer.stop()
        verificationRequest = null
        downloadedPath = ""
        transferState = "error"
        transferMessage = "Проверка SHA-256 не пройдена. Пакет не будет открыт."
        updateDialog.open()
    }
    function verifyPackage(path) {
        transferMessage = "Проверяем SHA-256…"
        var request = new XMLHttpRequest()
        verificationRequest = request
        request.onreadystatechange = function() {
            if (request !== app.verificationRequest || request.readyState !== 4) return
            verificationTimer.stop()
            app.verificationRequest = null
            try {
                if ((request.status !== 0 && request.status !== 200) || !request.response ||
                    request.response.byteLength === 0 || Hash.sha256(request.response) !== checker.checksum) {
                    app.verificationFailed()
                    return
                }
                app.downloadedPath = path
                app.transferState = "ready"
                app.transferMessage = "Пакет загружен и проверен по SHA-256. Откройте его для установки."
                updateDialog.open()
            } catch (e) { app.verificationFailed() }
        }
        try {
            request.open("GET", fileUrl(path))
            request.responseType = "arraybuffer"
            verificationTimer.start()
            request.send()
        } catch (e) { verificationFailed() }
    }

    function startDownload() {
        if (checker.phase !== "available" || transferState === "downloading") return
        downloadedPath = ""
        transferState = "downloading"
        transferMessage = "Загружаем и проверяем пакет…"
        downloader.download(checker.downloadUrl)
    }
    function openPackage() {
        if (!downloadedPath) return
        var url = fileUrl(downloadedPath)
        if (!Qt.openUrlExternally(url))
            transferMessage = "Не удалось открыть установщик. Откройте пакет в файловом менеджере: " + downloadedPath
    }
    UpdateChecker {
        id: checker
        installedBuild: BuildInfo.build
        onFinished: updateDialog.open()
    }
    UpdateDownload {
        id: downloader
        onFinished: function(path) {
            app.verifyPackage(path)
        }
        onErrorMessageChanged: {
            if (errorMessage && app.transferState === "downloading") {
                app.transferState = "error"
                app.transferMessage = "Не удалось загрузить или проверить пакет. " + errorMessage
                updateDialog.open()
            }
        }
    }
    Timer {
        id: verificationTimer
        interval: 30000
        onTriggered: {
            var request = app.verificationRequest
            app.verificationRequest = null
            if (request) request.abort()
            app.verificationFailed()
        }
    }
    Timer {
        interval: 1200
        running: true
        repeat: false
        onTriggered: checker.check()
    }
    Dialog {
        id: updateDialog
        parent: Overlay.overlay
        x: Math.max(0, (app.width - width) / 2)
        y: Math.max(0, (app.height - height) / 2)
        width: Math.min(app.width - 24, 460)
        modal: true
        title: "Обновление книги"
        closePolicy: Popup.CloseOnEscape | Popup.CloseOnPressOutside
        contentItem: ColumnLayout {
            spacing: 12
            Label {
                text: checker.stateText
                wrapMode: Text.WordWrap
                Layout.fillWidth: true
                font.pixelSize: 20
            }
            Label {
                visible: app.transferState !== "idle"
                text: app.transferMessage
                wrapMode: Text.WordWrap
                Layout.fillWidth: true
                font.pixelSize: 16
            }
            ProgressBar {
                visible: app.transferState === "downloading"
                value: downloader.progress / 100
                Layout.fillWidth: true
            }
            Button {
                visible: checker.phase === "available" && app.transferState !== "downloading" && app.transferState !== "ready"
                text: "Обновить"
                Layout.fillWidth: true
                onClicked: app.startDownload()
            }
            Button {
                visible: app.transferState === "ready"
                text: "Открыть пакет"
                Layout.fillWidth: true
                onClicked: app.openPackage()
            }
            Button {
                visible: checker.phase === "error" || checker.phase === "current"
                text: "Проверить снова"
                Layout.fillWidth: true
                onClicked: checker.check()
            }
            Button {
                text: "Закрыть"
                Layout.fillWidth: true
                onClicked: updateDialog.close()
            }
        }
    }

    Settings {
        id: preferences
        category: "Appearance"
        property real savedZoom: 1.65
        property int savedFontSize: 0
        property string savedPage: "index.html"
    }
    function validPage(path) {
        return path && !path.startsWith("/") && path.indexOf("..") < 0 &&
                /^[A-Za-z0-9_\/.\-]+\.html([?#].*)?$/.test(path)
    }
    function remember() {
        var current = web.url.toString()
        if (current.indexOf(siteRoot) !== 0) return
        var relative = current.substring(siteRoot.length)
        if (!validPage(relative)) return
        preferences.savedFontSize = fontSize
        preferences.savedPage = relative
        preferences.sync()
        savedNotice = true
        noticeTimer.restart()
    }
    function changeSize(delta) {
        fontSize = Math.max(12, Math.min(32, fontSize + delta))
    }
    Component.onCompleted: {
        // Migrate the zoom setting used by earlier builds.
        var previous = preferences.savedFontSize ||
                Math.round(preferences.savedZoom / 1.65 * defaultFontSize)
        fontSize = Math.max(12, Math.min(32, previous))
        if (validPage(preferences.savedPage))
            web.url = Qt.resolvedUrl("site/" + preferences.savedPage)
    }
    Timer {
        id: noticeTimer
        interval: 1800
        onTriggered: app.savedNotice = false
    }
    WebEngineProfile {
        id: recipeProfile
        storageName: "recipes"
        offTheRecord: false
    }
    header: ToolBar {
        height: 102
        Flickable {
            anchors.fill: parent
            anchors.margins: 4
            anchors.bottomMargin: 10
            clip: true
            contentWidth: toolbarRow.width
            contentHeight: height
            flickableDirection: Flickable.HorizontalFlick
            boundsBehavior: Flickable.StopAtBounds
            ScrollBar.horizontal: ScrollBar { policy: ScrollBar.AsNeeded }
            Row {
                id: toolbarRow
                spacing: 4
                anchors.verticalCenter: parent.verticalCenter
            ToolButton {
                text: "←"
                Accessible.name: "Назад"
                width: 68
                height: 88
                padding: 2
                font.pixelSize: 50
                enabled: web.canGoBack
                onClicked: web.goBack()
            }
            ToolButton {
                text: "Каталог"
                width: 180
                height: 88
                padding: 2
                font.pixelSize: 40
                onClicked: web.url = Qt.resolvedUrl("site/index.html")
            }
            ToolButton {
                text: "−"
                Accessible.name: "Уменьшить шрифт"
                width: 68
                height: 88
                padding: 2
                font.pixelSize: 50
                enabled: app.fontSize > 12
                onClicked: app.changeSize(-1)
            }
            ToolButton {
                text: String(app.fontSize)
                Accessible.name: "Размер шрифта " + app.fontSize + ". Нажмите для сброса."
                width: 80
                height: 88
                padding: 2
                font.pixelSize: 42
                onClicked: app.fontSize = app.defaultFontSize
            }
            ToolButton {
                text: "+"
                Accessible.name: "Увеличить шрифт"
                width: 68
                height: 88
                padding: 2
                font.pixelSize: 50
                enabled: app.fontSize < 32
                onClicked: app.changeSize(1)
            }
            ToolButton {
                text: app.savedNotice ? "Готово" : "Запомнить"
                Accessible.name: "Запомнить размер и открытый рецепт"
                width: 235
                height: 88
                padding: 2
                font.pixelSize: 38
                onClicked: app.remember()
            }
            ToolButton {
                text: "Обновления"
                width: 250
                height: 88
                padding: 2
                font.pixelSize: 36
                onClicked: {
                    updateDialog.open()
                    if (app.transferState !== "downloading") {
                        app.transferState = "idle"
                        app.downloadedPath = ""
                        checker.check()
                    }
                }
            }
            }
        }
    }
    WebEngineView {
        id: web
        anchors.fill: parent
        profile: recipeProfile
        zoomFactor: 1.65 * app.fontSize / app.defaultFontSize
        url: Qt.resolvedUrl("site/index.html")
        settings.localStorageEnabled: true
        settings.localContentCanAccessFileUrls: true
        settings.localContentCanAccessRemoteUrls: false
        onNavigationRequested: function(request) {
            if (request.url.toString().indexOf(app.siteRoot) !== 0)
                request.action = WebEngineNavigationRequest.IgnoreRequest
        }
    }
}
