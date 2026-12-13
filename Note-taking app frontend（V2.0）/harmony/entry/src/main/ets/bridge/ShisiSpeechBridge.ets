import { webview } from '@kit.ArkWeb';
import { speechRecognizer } from '@kit.CoreSpeechKit';
import { abilityAccessCtrl, common } from '@kit.AbilityKit';
import { BusinessError } from '@kit.BasicServicesKit';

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
      this.startEngine(language);
    }).catch((err: BusinessError) => {
      this.emit('error', err.message || '麦克风权限申请失败');
    });
  }

  stopSpeech(): void {
    if (this.engine === null || !this.sessionId) {
      return;
    }
    this.engine.finish(this.sessionId).catch((err: BusinessError) => {
      this.emit('error', err.message || '停止语音识别失败');
    });
  }

  getPlatformInfo(): string {
    return '{"platform":"harmony","version":"3.11.0"}';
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

  private startEngine(language: string): void {
    try {
      if (this.engine === null) {
        const extraParams: Record<string, Object> = {
          'language': language || 'zh-CN',
          'online': 0
        };
        this.engine = speechRecognizer.createEngine(extraParams);
        this.engine.setListener({
          onStart: (sessionId: string, eventMessage: string) => {
            this.emit('start', '');
          },
          onEvent: (sessionId: string, eventCode: number, eventMessage: string) => {
          },
          onResult: (sessionId: string, result: speechRecognizer.SpeechRecognitionResult, isLast: boolean) => {
            const text = this.pickText(result);
            if (!text) {
              return;
            }
            this.emit(isLast ? 'final' : 'partial', text);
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
        this.engine.finish(this.sessionId).catch(() => {
        });
      }

      this.sessionId = `${Date.now()}`;
      const audioInfo: speechRecognizer.AudioInfo = {
        audioType: 'pcm',
        sampleRate: 16000,
        soundChannel: 1,
        sampleBit: 16
      };
      this.engine.startListening({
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
