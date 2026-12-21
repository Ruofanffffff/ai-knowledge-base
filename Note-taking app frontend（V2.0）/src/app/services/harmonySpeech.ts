import type { SpeechListenCallbacks, SpeechListenOptions } from './speechService';

type Legacy = { startSpeech(language: string): void; stopSpeech(): void };
type SessionBridge = {
  startSpeechV2(language: string, id: string): void;
  stopSpeechV2(id: string): void;
  cancelSpeechV2(id: string): void;
};
type SpeechWindow = Window & {
  shisiHarmony?: Partial<Legacy & SessionBridge>;
  __shisiSpeechEvent?: (kind: string, json?: string) => void;
};

function sessionCapable(bridge: Partial<SessionBridge>): bridge is SessionBridge {
  return (
    typeof bridge.startSpeechV2 === 'function' &&
    typeof bridge.stopSpeechV2 === 'function' &&
    typeof bridge.cancelSpeechV2 === 'function'
  );
}

export function getHarmonySpeechBridge(): SessionBridge | Legacy | undefined {
  if (typeof window === 'undefined') return;
  const bridge = (window as SpeechWindow).shisiHarmony;
  if (!bridge) return;
  if (sessionCapable(bridge)) return bridge;
  if (typeof bridge.startSpeech === 'function' && typeof bridge.stopSpeech === 'function')
    return bridge as Legacy;
}

export function hasSpeechSessions() {
  const bridge = getHarmonySpeechBridge();
  return Boolean(bridge && 'startSpeechV2' in bridge && sessionCapable(bridge));
}

const descriptions = {
  permission: '请在系统设置中开启拾思的麦克风权限。',
  init: '语音识别启动失败，请重试。',
  silence: '没有听到声音，请再说一次。',
  stop: '未能确认录音停止，请检查麦克风状态。',
  timeout: '语音识别超时，请重试。',
  recognition: '未识别到完整语音，请重试。',
};
type Stage = keyof typeof descriptions;
function describe(stage: Stage, code?: unknown) {
  const hint = descriptions[stage];
  return typeof code === 'number' && Number.isSafeInteger(code) && Math.abs(code) <= 9999999999
    ? hint + '（错误码 ' + code + '）'
    : hint;
}

function errorStage(value: unknown): Stage {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(descriptions, value)
    ? (value as Stage)
    : 'recognition';
}

let sequence = 0;
let interrupt: (() => void) | undefined;

// ArkWeb exposes one global callback. A session owns it until end or cancellation.
// A legacy bridge cannot prove either the session identity or the final flag.
export function startHarmonyListening(options: SpeechListenOptions, callbacks: SpeechListenCallbacks) {
  const bridge = getHarmonySpeechBridge();
  const unavailable = { started: false, stop: async () => {} };
  const v2 = bridge && 'startSpeechV2' in bridge && sessionCapable(bridge) ? bridge : undefined;
  if (!bridge || options.signal?.aborted || (options.requireFinal && !v2)) {
    callbacks.onError?.(describe('init'));
    callbacks.onListeningChange?.(false);
    return unavailable;
  }
  interrupt?.();
  const host = window as SpeechWindow;
  const legacy = 'startSpeech' in bridge ? bridge : undefined;
  const id = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + '-' + ++sequence;
  const segments: string[] = [];
  let draft = '',
    ready = false,
    last = false,
    closed = false,
    stopping = false;
  let resolveStop: () => void;
  const done = new Promise<void>((resolve) => {
    resolveStop = resolve;
  });
  let stopTimer: ReturnType<typeof setTimeout> | undefined;
  const startupTimer = setTimeout(() => finish('timeout'), 12000);
  const hardTimer = setTimeout(() => finish('timeout'), Math.max(3000, options.maxDurationMs ?? 15000));

  function finish(stage?: Stage, code?: unknown, cancelled = false) {
    if (closed) return;
    closed = true;
    clearTimeout(startupTimer);
    clearTimeout(stopTimer);
    clearTimeout(hardTimer);
    options.signal?.removeEventListener('abort', abort);
    if (host.__shisiSpeechEvent === receive) delete host.__shisiSpeechEvent;
    if (interrupt === abort) interrupt = undefined;
    if (stage || cancelled) {
      try {
        if (v2) v2.cancelSpeechV2(id);
        else if (!stopping) legacy?.stopSpeech();
      } catch {
        stage = 'stop';
      }
    }
    resolveStop();
    if (!cancelled) {
      if (stage) callbacks.onError?.(describe(stage, code));
      else if (!draft) callbacks.onError?.(describe('silence'));
      else if (options.requireFinal && !last) callbacks.onError?.(describe('recognition'));
      else callbacks.onFinal?.(draft);
    }
    callbacks.onListeningChange?.(false);
  }

  function abort() {
    finish(undefined, undefined, true);
  }
  function start() {
    if (ready) return;
    clearTimeout(startupTimer);
    ready = true;
    callbacks.onListeningChange?.(true);
  }

  // Each index describes a replacement hypothesis for one clause. Never
  // reinterpret a gap, a revised sealed clause, or a trailing fragment as consent.
  function result(data: Record<string, unknown>, text: string) {
    const { segmentIndex: index, isFinal, isLast } = data;
    if (
      !ready ||
      !text ||
      typeof index !== 'number' ||
      !Number.isSafeInteger(index) ||
      index < 0 ||
      typeof isFinal !== 'boolean' ||
      typeof isLast !== 'boolean'
    )
      return finish('recognition');
    if (
      index < segments.length &&
      isFinal &&
      segments[index] === text &&
      isLast === (last && index === segments.length - 1)
    )
      return;
    if (last || index !== segments.length) return finish('recognition');
    draft = segments.join('') + text;
    if (isFinal) segments.push(text);
    last = isFinal && isLast;
    callbacks.onPartial?.(draft);
    if (isLast && !isFinal && options.requireFinal) finish('recognition');
  }

  function receive(kind: string, json?: string) {
    if (closed) return;
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(json || '{}');
    } catch {
      return finish('recognition');
    }
    if (!data || typeof data !== 'object') return finish('recognition');
    if (v2 ? data.sessionId !== id : data.sessionId !== undefined) return;
    const text = typeof data.text === 'string' ? data.text.trim() : '';
    if (kind === 'error') {
      const stage = !v2 && text === '未获得麦克风权限' ? 'permission' : errorStage(data.stage);
      return finish(stage, data.errorCode);
    }
    if (kind === 'end') return finish();
    if (kind === 'start') {
      if (v2 && !stopping) start();
      return;
    }
    if (v2) {
      if (kind !== 'result') return finish('recognition');
      result(data, text);
    } else if ((kind === 'partial' || kind === 'final') && text) {
      // Older shells emit start before permission. Only actual text proves activity.
      start();
      draft = text;
      callbacks.onPartial?.(text);
    }
  }

  function stop() {
    if (closed || stopping) return done;
    stopping = true;
    stopTimer = setTimeout(() => finish('stop'), 1500);
    try {
      if (v2) v2.stopSpeechV2(id);
      else legacy?.stopSpeech();
    } catch {
      finish('stop');
    }
    return done;
  }

  interrupt = abort;
  host.__shisiSpeechEvent = receive;
  options.signal?.addEventListener('abort', abort, { once: true });
  try {
    if (v2) v2.startSpeechV2(options.language || 'zh-CN', id);
    else legacy?.startSpeech(options.language || 'zh-CN');
    return { stop, started: true };
  } catch {
    finish('init');
    return unavailable;
  }
}
