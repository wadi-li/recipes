import QtQuick 2.12
import QtQuick.Controls 2.12
import QtQuick.Layouts 1.12
import Qt.labs.settings 1.0
import QtWebEngine 1.10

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
