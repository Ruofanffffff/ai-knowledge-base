import { webview } from '@kit.ArkWeb';
import { common } from '@kit.AbilityKit';
import { ShisiSpeechBridge } from '../bridge/ShisiSpeechBridge';

@Entry
@Component
struct Index {
  private controller: webview.WebviewController = new webview.WebviewController();
  private bridge: ShisiSpeechBridge | null = null;

  aboutToAppear(): void {
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    this.bridge = new ShisiSpeechBridge(this.controller, context);
  }

  build() {
    Column() {
      Web({ src: $rawfile('www/index.html'), controller: this.controller })
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(true)
        .mixedMode(MixedMode.All)
        .javaScriptProxy({
          object: this.bridge as ShisiSpeechBridge,
          name: 'shisiHarmony',
          methodList: ['startSpeech', 'stopSpeech', 'getPlatformInfo', 'setSystemBarTheme'],
          controller: this.controller
        })
        .width('100%')
        .height('100%')
    }
    .width('100%')
    .height('100%')
    .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])
  }

  onBackPress(): boolean {
    try {
      if (this.controller.accessBackward()) {
        this.controller.backward();
        return true;
      }
    } catch (err) {
      return false;
    }
    return false;
  }
}
