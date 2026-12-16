import { SpeechService } from './speechService';

export function localVoice() {
  const list = window.speechSynthesis?.getVoices?.() ?? [];
  const local = list.filter((v) => v.localService && /^zh([-_]|$)/i.test(v.lang));
  return local.find((v) => /CN|Hans/i.test(v.lang)) ?? local[0];
}

export function supportsConversation() {
  return Boolean(localVoice() && window.SpeechSynthesisUtterance && SpeechService.getProvider() !== 'none');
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
export function hearLine(signal: AbortSignal, show: (value: string) => void) {
  return new Promise<string>((resolve, reject) => {
    if (signal.aborted) return reject(cancelled());
    let handle: Awaited<ReturnType<typeof SpeechService.startListening>> | undefined;
    let final = '',
      partial = '',
      error = false,
      ended = false,
      closing = false,
      closed = false;
    let silence = 0;
    const hard = window.setTimeout(() => {
      error = true;
      void finish();
    }, 25000);
    const idle = window.setTimeout(() => {
      if (!partial && !final) void finish();
    }, 10000);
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
      if (!closing) void handle?.stop().catch(() => {});
      reject(cancelled());
    }
    async function finish() {
      if (closing || closed) return;
      closing = true;
      clearTimeout(silence);
      try {
        if (!handle?.started) throw new Error('not started');
        await handle.stop();
        if (closed) return;
        if (error || !final || partial || final.length > 4000) throw new Error('incomplete speech');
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
      { language: 'zh-CN', maxDurationMs: 24000, requireFinal: true },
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
          ended = !active;
          if (ended) schedule(final && !partial ? 120 : 1700);
        },
        onError() {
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
