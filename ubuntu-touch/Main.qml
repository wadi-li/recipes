import QtQuick 2.12
import QtQuick.Controls 2.12
import QtWebEngine 1.10

ApplicationWindow {
    id: app
    visible: true
    width: 480
    height: 800
    title: "Рецепты"
    property real pageZoom: 1.65
    WebEngineProfile {
        id: recipeProfile
        storageName: "recipes"
        offTheRecord: false
    }
    header: ToolBar {
        height: 56
        Row {
            anchors.verticalCenter: parent.verticalCenter
            ToolButton {
                text: "←"
                width: 48
                height: 54
                font.pixelSize: 26
                enabled: web.canGoBack
                onClicked: web.goBack()
            }
            ToolButton {
                text: "Каталог"
                width: 100
                height: 54
                font.pixelSize: 20
                onClicked: web.url = Qt.resolvedUrl("site/index.html")
            }
            ToolButton {
                text: "−"
                width: 44
                height: 54
                font.pixelSize: 24
                enabled: app.pageZoom > 1.15
                onClicked: app.pageZoom = Math.max(1.15, app.pageZoom - 0.25)
            }
            ToolButton {
                text: Math.round(app.pageZoom * 100) + "%"
                width: 65
                height: 54
                font.pixelSize: 18
                onClicked: app.pageZoom = 1.65
            }
            ToolButton {
                text: "+"
                width: 44
                height: 54
                font.pixelSize: 24
                enabled: app.pageZoom < 2.4
                onClicked: app.pageZoom = Math.min(2.4, app.pageZoom + 0.25)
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
