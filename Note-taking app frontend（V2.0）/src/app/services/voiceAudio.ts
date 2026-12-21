import { hasSpeechSessions } from './harmonySpeech';
import { SpeechService } from './speechService';

export function localVoice() {
  let list: SpeechSynthesisVoice[];
  try {
    list = window.speechSynthesis?.getVoices?.() ?? [];
  } catch {
    return;
  }
  const local = list.filter((v) => v.localService === true && /^zh([-_]|$)/i.test(v.lang));
  return local.find((v) => /CN|Hans/i.test(v.lang)) ?? local[0];
}

export function supportsConversation() {
  const provider = SpeechService.getProvider();
  return Boolean(
    localVoice() &&
      window.SpeechSynthesisUtterance &&
      provider !== 'none' &&
      (provider !== 'harmony' || hasSpeechSessions())
  );
}

export function subscribeVoices(refresh: () => void) {
  const synth = window.speechSynthesis;
  synth?.addEventListener?.('voiceschanged', refresh);
  return () => synth?.removeEventListener?.('voiceschanged', refresh);
}

export class IncompleteSpeech extends Error {
  constructor(readonly hint?: string) {
    super('incomplete speech');
  }
}

const cancelled = () => new DOMException('Session ended', 'AbortError');

export function speakLine(text: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const voice = localVoice();
    if (signal.aborted) return reject(cancelled());
    if (!voice) return reject(new Error('no voice'));
    const speech = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    const timer = window.setTimeout(fail, Math.max(12000, text.length * 650));
    function detach() {
      clearTimeout(timer);
      signal.removeEventListener('abort', fail);
      utterance.onend = utterance.onerror = null;
    }
    function fail() {
      detach();
      speech.cancel();
      reject(signal.aborted ? cancelled() : new Error('speech failed'));
    }
    signal.addEventListener('abort', fail, { once: true });
    utterance.onerror = fail;
    utterance.onend = () => {
      detach();
      // Let speaker output drain before opening a new recognition session.
      window.setTimeout(() => (signal.aborted ? reject(cancelled()) : resolve()), 280);
    };
    try {
      speech.speak(utterance);
    } catch {
      fail();
    }
  });
}

// Providers differ on the ordering of final, end and stop. Consume one utterance
// once, and only after the recorder has stopped. Partial text is display-only.
export function hearLine(signal: AbortSignal, show: (value: string) => void, onReady?: () => void) {
  return new Promise<string>((resolve, reject) => {
    if (signal.aborted) return reject(cancelled());
    let handle: Awaited<ReturnType<typeof SpeechService.startListening>> | undefined;
    let final = '',
      partial = '',
      error = false,
      ended = false,
      closing = false,
      closed = false;
    let silence = 0,
      idle = 0;
    let hint: string | undefined;
    const harmony = SpeechService.getProvider() === 'harmony';
    const hard = window.setTimeout(() => {
      error = true;
      void finish();
    }, 25000);
    function schedule(ms: number) {
      if (closing || closed) return;
      clearTimeout(silence);
      silence = window.setTimeout(finish, ms);
    }
    function clear() {
      clearTimeout(hard);
      clearTimeout(idle);
      clearTimeout(silence);
      signal.removeEventListener('abort', abort);
    }
    function abort() {
      if (closed) return;
      closed = true;
      clear();
      // The Harmony bridge observes this signal and must cancel, never finish, on abort.
      if (!closing && !harmony) void handle?.stop().catch(() => {});
      reject(cancelled());
    }
    async function finish() {
      if (closing || closed) return;
      closing = true;
      clearTimeout(silence);
      try {
        if (!handle?.started) throw new IncompleteSpeech(hint);
        await handle.stop();
        if (closed) return;
        if (error || !final || partial || final.length > 4000) throw new IncompleteSpeech(hint);
        resolve(final);
      } catch (cause) {
        reject(cause);
      } finally {
        closed = true;
        clear();
      }
    }
    signal.addEventListener('abort', abort, { once: true });
    SpeechService.startListening(
      { language: 'zh-CN', maxDurationMs: 24000, requireFinal: true, signal },
      {
        onPartial(value) {
          if (closed || !value.trim()) return;
          partial = value.trim();
          show(partial);
          schedule(1800);
        },
        onFinal(value) {
          if (closed || !value.trim()) return;
          const line = value.trim();
          // Providers can repeat a final or emit multiple fragments.
          if (!final || line.startsWith(final)) final = line;
          else if (!final.endsWith(line)) final += line;
          partial = '';
          show(final);
          schedule(ended ? 120 : 1400);
        },
        onListeningChange(active) {
          if (closed) return;
          if (active && !idle) {
            onReady?.();
            idle = window.setTimeout(() => {
              if (!partial && !final) void finish();
            }, 10000);
          }
          ended = !active;
          if (ended) schedule(error ? 0 : final && !partial ? 120 : 1700);
        },
        onError(message) {
          if (harmony) hint = message;
          error = true;
          schedule(0);
        },
      }
    )
      .then((h) => {
        if (closed || closing) {
          void h.stop().catch(() => {});
          return;
        }
        handle = h;
        if (!h.started || error) void finish();
      })
      .catch(() => {
        error = true;
        void finish();
      });
  });
}
