import { answer, route } from '../../../../shared/companion.mjs';
import type { Companion } from './useCompanion';
import type { AgentResult, askAgent } from './voiceAgent';
import { bookmarkTarget, captureId, type Preview } from './voiceActions';

type Context = { input: string; previous: string[] };
type Pending =
  | { kind: 'dictate' | 'search' }
  | { kind: 'note'; text: string; id: string }
  | { kind: 'star' | 'undo'; target: Preview }
  | { kind: 'page'; path: string; name: string }
  | { kind: 'cloud'; context: Context; profile: boolean }
  | { kind: 'follow'; previous: string[] };
export type SpokenReply = {
  text: string;
  say?: string;
  pending?: Pending;
  sources?: AgentResult['sources'];
  exit?: 'end' | 'manual';
  path?: string;
};
type Handlers = {
  model: Companion;
  agent: boolean;
  signal: AbortSignal;
  save: (text: string, id: string) => Promise<boolean>;
  star: (target: Preview, value: boolean) => Promise<boolean>;
  ask: typeof askAgent;
};

function page(name: string, path: string): SpokenReply {
  return { text: '要打开' + name + '吗？请说“确认打开”或“取消”。', pending: { kind: 'page', name, path } };
}
function record(input: string): SpokenReply {
  if (input.length > 180) return { text: '内容较长，请切换到文字输入核对后保存。' };
  return {
    text: '要把这句原话存入待整理吗？',
    say: '我听到的是“' + input + '”。要存入待整理吗？请说“确认保存”或“取消”。',
    pending: { kind: 'note', text: input, id: captureId() },
  };
}
function bookmark(m: Companion, title: string): SpokenReply {
  const info = bookmarkTarget(m, title);
  if (!info.target) return { text: info.text };
  return {
    text: '要收藏《' + title + '》吗？',
    say: '要收藏《' + title + '》吗？请说“确认收藏”或“取消”。',
    pending: { kind: 'star', target: info.target },
  };
}
function permission(input: string, previous: string[], profile: boolean): SpokenReply {
  if (input.length > 180) return { text: '这句比较长，请切换到文字输入核对后发送。' };
  const quote = previous.length ? '你之前说的' + (previous.length === 1 ? '一句' : '两句') + '和' : '';
  const text = '要把' + quote + '这句发给通义千问吗？';
  const say =
    '要把' +
    quote +
    '“' +
    input +
    '”发给通义千问吗？说“只发问题”，或说“允许查资料”一并发送检索结果。也可以取消。';
  return { text, say, pending: { kind: 'cloud', context: { input, previous }, profile } };
}

function modelReply(reply: AgentResult, context: Context, m: Companion): SpokenReply {
  switch (reply.kind) {
    case 'capture':
      return record(context.input);
    case 'bookmark':
      return bookmark(m, reply.title);
    case 'page':
      return page(reply.page, reply.path);
    default: {
      const clean = reply.text.replace(/\[S\d+\]/g, '').trim();
      const say = clean.length > 180 ? clean.slice(0, 175) + '。后面的内容可以看屏幕。' : clean;
      return {
        text: reply.text,
        say: say + (reply.kind === 'answer' ? ' 可以接着问，或说新话题。' : ''),
        sources: reply.sources,
        pending: { kind: 'follow', previous: [...context.previous, context.input].slice(-2) },
      };
    }
  }
}

// All actions and sharing decisions consume one fresh, complete utterance.
// Model text, partial transcripts and ordinary assent never count as confirmation.
export async function respond(raw: string, last: SpokenReply | undefined, h: Handlers): Promise<SpokenReply> {
  const input = raw.trim();
  const cmd = input.replace(/[。！!，,\s]/g, '');
  const p = last?.pending;
  const m = h.model;
  if (h.signal.aborted) throw new Error('cancelled');
  if (/^(结束|结束对话|结束聊天|再见|停止聆听|不用了|退出|停止)$/.test(cmd))
    return { text: '再见。', exit: 'end' };
  if (/^(改用文字|文字输入|切换文字|切换到文字输入)$/.test(cmd)) return { text: '', exit: 'manual' };
  if (/^(新话题|换个话题|换话题|重新开始)$/.test(cmd)) return { text: '好，想聊点什么？' };
  if (/^(再说一遍|再读一次|重复一遍)$/.test(cmd) && last) return last;
  const action = route(input);
  if (action.kind === 'stop' || /^(取消|算了|不要|不用|别发|不发|不保存|不收藏|别打开)$/.test(cmd))
    return { text: '好，已取消。' };
  if (p?.kind === 'note' && cmd === '确认保存') {
    return { text: (await h.save(p.text, p.id)) ? '已记入待整理。' : '保存结果还不确定，请先核对待整理。' };
  }
  if (p?.kind === 'star' && cmd === '确认收藏') {
    if (!(await h.star(p.target, true))) return { text: '收藏未确认，请重新核对。' };
    return {
      text: '已收藏。需要撤销可以说“撤销收藏”。',
      pending: { kind: 'undo', target: { ...p.target, rev: p.target.rev + 1 } },
    };
  }
  if (p?.kind === 'undo' && cmd === '撤销收藏')
    return { text: (await h.star(p.target, false)) ? '已撤销收藏。' : '请先核对最新收藏状态。' };
  if (p?.kind === 'page' && cmd === '确认打开') return { text: '正在打开' + p.name + '。', path: p.path };
  if (p?.kind === 'cloud') {
    const library = cmd === '允许查资料' || cmd === '允许资料和偏好';
    const profile = cmd === '允许用偏好' || cmd === '允许资料和偏好';
    if (!h.agent || !m.account || (profile && (!p.profile || !m.p.chat)))
      return { text: '当前无法按这个范围查询。这次没有发送。' };
    if (!library && !profile && cmd !== '只发问题') return { text: '这次没有发送。请重新说出你的问题。' };
    const { input, previous } = p.context;
    const reply = await h.ask(
      input,
      { consent: true, library, profile },
      h.signal,
      previous.length ? { previousInputs: previous, consent: true } : undefined
    );
    if (h.signal.aborted) throw new Error('cancelled');
    if (previous.length && reply.kind !== 'answer' && reply.kind !== 'clarify')
      return { text: '追问只能查询，请说“新话题”后再操作。' };
    return modelReply(reply, p.context, m);
  }
  if (p && ['note', 'star', 'page'].includes(p.kind))
    return { text: '没有听到明确确认，已取消。请重新说一次。' };
  if (
    /^(确认|好的?|是的?|确认保存|确认收藏|撤销收藏|确认打开|允许查资料|允许资料和偏好|允许用偏好|只发问题)$/.test(
      cmd
    )
  )
    return { text: '目前没有要确认的操作。' };
  if (action.kind === 'moment') return { text: '听到了。这句不会记入笔记，也不会发给云端助手。' };
  if (p?.kind === 'follow') return permission(input, p.previous, m.p.chat);
  if (p?.kind === 'dictate') return record(input);
  if (p?.kind === 'search') return { text: answer('帮我查' + input, m.notes, m).text };
  if (/^(你好|嗨|在吗|你好拾思|拾思你好)[？?]?$/.test(cmd))
    return { text: '我在。你想记点什么，还是查一查以前的笔记？' };
  if (/^(?:请)?(?:帮我)?(?:记一下|记下来|记一条|记个笔记|记录一下|记笔记)$/.test(cmd))
    return { text: '好，想记点什么？', pending: { kind: 'dictate' } };
  if (/^(?:请)?(?:帮我)?(?:找|查|搜|搜索|查找)(?:一下)?(?:我的|以前的|之前的)?笔记[？?]?$/.test(cmd))
    return { text: '想查哪个主题的笔记？', pending: { kind: 'search' } };
  const cloud = input.match(/^(?:请)?(?:帮我)?(?:问问云端|问云端|用云端|云端助手)[，,。:：\s]*(.*)$/s);
  if (cloud) {
    if (!h.agent || !m.account) return { text: '云端助手暂不可用。可以直接问我，或者说“记一下”。' };
    const question = cloud[1].trim();
    if (!question) return { text: '请说“问云端”，再接上你的问题。' };
    if (['moment', 'stop'].includes(route(question).kind)) return { text: '这句话没有发给云端助手。' };
    return permission(question, [], m.p.chat);
  }
  switch (action.kind) {
    case 'go':
      return page(
        input.replace(/^(?:请)?(?:帮我)?(?:打开|查看|进入)/, '').replace(/[。！!]+$/, ''),
        action.path
      );
    case 'record':
      return record(input);
    case 'star':
      return bookmark(m, action.title);
    case 'ask': {
      const result = answer(input, m.notes, m);
      return { text: result.text };
    }
    default:
      return {
        text:
          '你想记下这句话，还是问个问题？记录请说“记一下”，再说内容。' +
          (h.agent ? '需要云端分析可以说“问云端”，再说问题。' : ''),
      };
  }
}
