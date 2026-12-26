import QtQuick 2.12
import QtQuick.Controls 2.12
import QtWebEngine 1.10

ApplicationWindow {
    id: app
    visible: true
    width: 480
    height: 800
    title: "Рецепты"
    WebEngineProfile {
        id: recipeProfile
        storageName: "recipes"
        offTheRecord: false
    }
    header: ToolBar {
        Row {
            ToolButton {
                text: "←"
                enabled: web.canGoBack
                onClicked: web.goBack()
            }
            ToolButton {
                text: "Каталог"
                onClicked: web.url = Qt.resolvedUrl("site/index.html")
            }
        }
    }
    WebEngineView {
        id: web
        anchors.fill: parent
        profile: recipeProfile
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
