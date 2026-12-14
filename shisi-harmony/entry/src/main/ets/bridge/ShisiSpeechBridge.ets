import { webview } from '@kit.ArkWeb';
import { speechRecognizer } from '@kit.CoreSpeechKit';
import { abilityAccessCtrl, common } from '@kit.AbilityKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { window } from '@kit.ArkUI';

interface SpeechResultItem {
  text?: string;
}

interface SpeechResultBody {
  text?: string;
  result?: string;
  results?: SpeechResultItem[];
}

interface SpeechEventPayload {
  text: string;
  message: string;
}

export class ShisiSpeechBridge {
  private controller: webview.WebviewController;
  private context: common.UIAbilityContext;
  private engine: speechRecognizer.SpeechRecognitionEngine | null = null;
  private sessionId: string = '';

  constructor(controller: webview.WebviewController, context: common.UIAbilityContext) {
    this.controller = controller;
    this.context = context;
  }

  startSpeech(language: string): void {
    this.emit('start', '');
    this.ensurePermission().then((granted: boolean) => {
      if (!granted) {
        this.emit('error', '未获得麦克风权限');
        return;
      }
      this.startEngine(language).catch((err: BusinessError) => {
        this.emit('error', err.message || '语音识别初始化失败');
      });
    }).catch((err: BusinessError) => {
      this.emit('error', err.message || '麦克风权限申请失败');
    });
  }

  stopSpeech(): void {
    const engine = this.engine;
    if (engine === null || !this.sessionId) {
      return;
    }
    try {
      engine.finish(this.sessionId);
    } catch (err) {
      const error = err as BusinessError;
      this.emit('error', error.message || '停止语音识别失败');
    }
  }

  getPlatformInfo(): string {
    return '{"platform":"harmony","version":"3.12.0"}';
  }

  setSystemBarTheme(isDark: boolean): void {
    const contentColor = isDark ? '#FFE8E6FF' : '#FF1C1C1E';
    window.getLastWindow(this.context).then((win: window.Window) => {
      win.setWindowSystemBarProperties({
        statusBarColor: '#00000000',
        navigationBarColor: '#00000000',
        statusBarContentColor: contentColor,
        navigationBarContentColor: contentColor,
        isStatusBarLightIcon: isDark,
        isNavigationBarLightIcon: isDark
      }).catch((err: BusinessError) => {
        console.error(`setSystemBarTheme failed: ${JSON.stringify(err)}`);
      });
    }).catch((err: BusinessError) => {
      console.error(`getLastWindow failed: ${JSON.stringify(err)}`);
    });
  }

  private ensurePermission(): Promise<boolean> {
    return new Promise<boolean>((resolve: (value: boolean) => void) => {
      const atManager = abilityAccessCtrl.createAtManager();
      atManager.requestPermissionsFromUser(this.context, ['ohos.permission.MICROPHONE'])
        .then((result) => {
          const granted = result.authResults.length > 0 && result.authResults[0] === 0;
          resolve(granted);
        })
        .catch(() => {
          resolve(false);
        });
    });
  }

  private async startEngine(language: string): Promise<void> {
    try {
      let engine = this.engine;
      if (engine === null) {
        const params: speechRecognizer.CreateEngineParams = {
          language: language || 'zh-CN',
          // 1 = offline recognition, the only mode Core Speech Kit supports.
          online: 1,
          extraParams: {
            'locate': 'CN',
            'recognizerMode': 'long'
          }
        };
        engine = await speechRecognizer.createEngine(params);
        this.engine = engine;
        engine.setListener({
          onStart: (sessionId: string, eventMessage: string) => {
            this.emit('start', '');
          },
          onEvent: (sessionId: string, eventCode: number, eventMessage: string) => {
          },
          onResult: (sessionId: string, result: speechRecognizer.SpeechRecognitionResult) => {
            const text = this.pickText(result);
            if (!text) {
              return;
            }
            this.emit(result.isLast ? 'final' : 'partial', text);
          },
          onComplete: (sessionId: string, eventMessage: string) => {
            this.emit('end', '');
          },
          onError: (sessionId: string, errorCode: number, errorMessage: string) => {
            this.emit('error', errorMessage || `语音识别错误 ${errorCode}`);
          }
        });
      }

      if (this.sessionId) {
        try {
          engine.finish(this.sessionId);
        } catch (err) {
        }
      }

      this.sessionId = `${Date.now()}`;
      const audioInfo: speechRecognizer.AudioInfo = {
        audioType: 'pcm',
        sampleRate: 16000,
        soundChannel: 1,
        sampleBit: 16
      };
      engine.startListening({
        sessionId: this.sessionId,
        audioInfo: audioInfo
      });
    } catch (err) {
      const error = err as BusinessError;
      this.emit('error', error.message || '语音识别初始化失败');
    }
  }

  private pickText(result: speechRecognizer.SpeechRecognitionResult): string {
    const raw = result.result;
    if (!raw) {
      return '';
    }
    try {
      const body = JSON.parse(raw) as SpeechResultBody;
      if (body.text) {
        return body.text.trim();
      }
      if (body.result) {
        return body.result.trim();
      }
      if (body.results && body.results.length > 0) {
        const first = body.results[0];
        if (first.text) {
          return first.text.trim();
        }
      }
    } catch (err) {
      return raw.trim();
    }
    return raw.trim();
  }

  private emit(kind: string, text: string): void {
    const payload: SpeechEventPayload = {
      text: text,
      message: kind === 'error' ? text : ''
    };
    const payloadJson = JSON.stringify(payload);
    const script = `window.__shisiSpeechEvent && window.__shisiSpeechEvent(${JSON.stringify(kind)}, ${JSON.stringify(payloadJson)})`;
    try {
      this.controller.runJavaScript(script);
    } catch (err) {
      // 页面尚未加载完成时忽略，JS 侧会按超时收尾。
    }
  }
}
