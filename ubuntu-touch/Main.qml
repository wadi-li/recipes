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
    title: "Рецепты"
    property real pageZoom: 1.65
    property real defaultZoom: 1.65
    Settings {
        id: preferences
        category: "Appearance"
        property real savedZoom: 1.65
    }
    function saveZoom() {
        preferences.savedZoom = pageZoom
        preferences.sync()
        notice.text = "Сохранено"
        noticeTimer.restart()
    }
    function resetZoom() {
        pageZoom = defaultZoom
        preferences.savedZoom = defaultZoom
        preferences.sync()
        notice.text = "Сброшено"
        noticeTimer.restart()
    }
    Component.onCompleted: pageZoom = Math.max(1.15, Math.min(2.4, preferences.savedZoom))
    Timer {
        id: noticeTimer
        interval: 2000
        onTriggered: notice.text = ""
    }
    WebEngineProfile {
        id: recipeProfile
        storageName: "recipes"
        offTheRecord: false
    }
    header: ToolBar {
        height: notice.text.length ? 172 : 144
        ColumnLayout {
            anchors.fill: parent
            anchors.margins: 4
            spacing: 4
            RowLayout {
                Layout.fillWidth: true
                spacing: 3
            ToolButton {
                text: "←"
                Layout.preferredWidth: 50
                Layout.preferredHeight: 64
                font.pixelSize: 28
                enabled: web.canGoBack
                onClicked: web.goBack()
            }
            ToolButton {
                text: "Каталог"
                Layout.fillWidth: true
                Layout.preferredHeight: 64
                font.pixelSize: 26
                onClicked: web.url = Qt.resolvedUrl("site/index.html")
            }
            ToolButton {
                text: "−"
                Layout.preferredWidth: 48
                Layout.preferredHeight: 64
                font.pixelSize: 28
                enabled: app.pageZoom > 1.15
                onClicked: app.pageZoom = Math.max(1.15, app.pageZoom - 0.25)
            }
            ToolButton {
                text: Math.round(app.pageZoom * 100) + "%"
                Layout.preferredWidth: 72
                Layout.preferredHeight: 64
                font.pixelSize: 24
                onClicked: app.pageZoom = app.defaultZoom
            }
            ToolButton {
                text: "+"
                Layout.preferredWidth: 48
                Layout.preferredHeight: 64
                font.pixelSize: 28
                enabled: app.pageZoom < 2.4
                onClicked: app.pageZoom = Math.min(2.4, app.pageZoom + 0.25)
            }
            }
            RowLayout {
                Layout.fillWidth: true
                spacing: 6
                Button {
                    id: saveButton
                    Layout.fillWidth: true
                    Layout.preferredWidth: 1
                    Layout.preferredHeight: 68
                    padding: 3
                    text: "Запомнить текущий"
                    contentItem: Text {
                        text: saveButton.text
                        font.pixelSize: 22
                        color: saveButton.palette.buttonText
                        horizontalAlignment: Text.AlignHCenter
                        verticalAlignment: Text.AlignVCenter
                        wrapMode: Text.WordWrap
                    }
                    onClicked: app.saveZoom()
                }
                Button {
                    id: resetButton
                    Layout.fillWidth: true
                    Layout.preferredWidth: 1
                    Layout.preferredHeight: 68
                    padding: 3
                    text: "Сбросить размер шрифта"
                    contentItem: Text {
                        text: resetButton.text
                        font.pixelSize: 22
                        color: resetButton.palette.buttonText
                        horizontalAlignment: Text.AlignHCenter
                        verticalAlignment: Text.AlignVCenter
                        wrapMode: Text.WordWrap
                    }
                    onClicked: app.resetZoom()
                }
            }
            Label {
                id: notice
                visible: text.length > 0
                Layout.alignment: Qt.AlignHCenter
                font.pixelSize: 18
            }
        }
    }
    WebEngineView {
        id: web
        anchors.fill: parent
        profile: recipeProfile
        zoomFactor: app.pageZoom
        url: Qt.resolvedUrl("site/index.html")
        settings.localStorageEnabled: true
        settings.localContentCanAccessFileUrls: true
        settings.localContentCanAccessRemoteUrls: false
        onNavigationRequested: function(request) {
            if (request.url.toString().indexOf("file:") !== 0)
                request.action = WebEngineNavigationRequest.IgnoreRequest
        }
    }
}
