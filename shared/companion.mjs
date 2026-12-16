// Shared by the signed-in API and the guest client. Only explicit decisions are stored.
export const stories = [
  {
    id: 'path',
    tags: ['散步', '写作'],
    title: '想不出开头，去走一走',
    by: '斯坦福大学新闻',
    date: '2014.04.24',
    kind: '研究报道',
    body: '研究者把走路和坐着想点子的表现放在一起比较。散步时，人们往往能提出更多不同的想法，刚坐下后也有类似表现。需要找出唯一答案时，结果就不一样了。',
    idea: '下次出门，为同一段小路想三个不同的开头，回来再选。',
    url: 'https://news.stanford.edu/stories/2014/04/walking-vs-sitting-042414',
  },
  {
    id: 'margin',
    tags: ['阅读'],
    title: '一本年历的空白页，藏着另一本书',
    by: '美国国会图书馆',
    date: '2026.09.18',
    kind: '藏书博客',
    body: '一本 1677 年的年历里，夹着留给读者书写的空白页。有人在上面记下指南针的偏差，也抄下宝石的资料。几百年后，这些手迹仍在讲述一个人曾经好奇过什么。',
    idea: '翻开最近在读的书，给今天最想记住的那句话写一句旁注。',
    url: 'https://blogs.loc.gov/bibliomania/2026/09/18/handwritten-notes-in-almanacs/',
  },
  {
    id: 'street',
    tags: ['摄影', '散步'],
    title: '如果这条街明天变了',
    by: '美国国会图书馆',
    date: '2017.04',
    kind: '教育博客',
    body: '从一张街景老照片开始，对照今天的街区。想想有什么细节可能会消失，再决定要为以后的人留下怎样的一张照片。那些容易忽略的招牌和台阶，也会成为故事的线索。',
    idea: '挑一个熟悉的街角拍下来，用一句话说出你想留下的细节。',
    url: 'https://blogs.loc.gov/teachers/2017/04/helping-students-explore-their-communitys-past-through-photography/',
  },
  {
    id: 'middle',
    tags: ['写作'],
    title: '第一句，可以留到最后',
    by: '普渡大学写作中心',
    date: '常青指南',
    kind: '写作指南',
    body: '迟迟写不下第一句时，可以从最有把握的部分动笔。等到中间的内容落定，再回头看，开头需要带读者去哪里也会变得更清楚。',
    idea: '先写最有画面感的一个场景，把第一行留白。',
    url: 'https://owl.purdue.edu/owl/general_writing/the_writing_process/writers_block/',
  },
];

const day = 86400000;
const patterns = {
  散步: /沿河|散步|步行|走了一圈/,
  写作: /写作|游记|写不下去|段落|第一段|写东西/,
  阅读: /读书|读几页|阅读|读完一章|看书|读两页/,
  摄影: /摄影|拍照|拍摄|拍下/,
};
export const topics = Object.keys(patterns);
export const styles = ['先说重点', '分步说明'];
const skip =
  /https?:\/\/|[？?]|朋友说|同事说|别人说|[他她]喜欢|据说|转述|引用|「|“|不喜欢|不爱|讨厌|不想|并不|不要记|不感兴趣|不再|不擅长|别记|失眠|焦虑|抑郁|确诊|看病|用药/;
export const plain = (text) =>
  String(text ?? '')
    .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
export const titleOf = (n) => plain(n.content).slice(0, 20);
export const valid = (n) =>
  !n.failed &&
  !n.deleted &&
  (!n.sourceType || n.sourceType === 'manual') &&
  ['archived', 'inbox'].includes(n.status) &&
  !!plain(n.content);
export const initial = () => ({
  rev: 0,
  learn: true,
  chat: true,
  letters: false,
  gap: 3,
  style: '',
  pinned: [],
  excluded: [],
  stars: [],
  saved: [],
  hidden: [],
  read: [],
  sent: [],
  last: 0,
  unread: '',
});

export function profile(notes, p, now) {
  const source = p.learn
    ? [...new Map(notes.map((n) => [n.id, n])).values()]
        .filter(valid)
        .map((n) => ({ id: n.id, age: now - new Date(n.createdAt).getTime(), text: plain(n.content) }))
        .filter((n) => n.age >= 0 && n.age < 90 * day && !skip.test(n.text))
        .sort((a, b) => a.age - b.age)
    : [];
  const traces = topics
    .filter((t) => !p.excluded.includes(t))
    .map((topic) => {
      const matches = source.filter((n) => patterns[topic].test(n.text));
      const recent = matches.filter((n) => n.age < 7 * day);
      const stable = matches.length > 1 && matches[matches.length - 1].age - matches[0].age >= 7 * day;
      const pinned = p.pinned.includes(topic);
      return {
        topic,
        pinned,
        stable,
        recent: recent.length,
        age: matches[0]?.age ?? Infinity,
        ids: (stable || pinned ? matches : recent).map((n) => n.id),
      };
    })
    .filter((x) => x.pinned || x.ids.length)
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        p.pinned.indexOf(a.topic) - p.pinned.indexOf(b.topic) ||
        Number(b.stable) - Number(a.stable) ||
        a.age - b.age ||
        b.recent - a.recent
    );
  const styleNote = !p.style && source.find((n) => styles.some((s) => n.text.includes(s)));
  return {
    traces: traces.map(({ age, ...item }) => item),
    interests: traces.filter((t) => t.stable || t.pinned).map((t) => t.topic),
    style: p.style || styles.find((s) => styleNote && styleNote.text.includes(s)) || styles[0],
    styleId: styleNote?.id,
  };
}

export function rank(p, view) {
  return stories
    .filter((s) => !p.hidden.includes(s.id))
    .map((story) => {
      const matches = view.interests.filter((t) => story.tags.includes(t));
      const recent = view.traces.filter((t) => matches.includes(t.topic) && t.recent > 1);
      return {
        story,
        matches,
        score: (matches.includes(view.interests[0]) ? 100 : 0) + 5 * matches.length + recent.length,
      };
    })
    .sort((a, b) => b.score - a.score);
}

// Expire a pending recommendation immediately when its evidence disappears.
export function snapshot(notes, settings, now = Date.now()) {
  const p = { ...settings };
  const view = profile(notes, p, now);
  if (!p.letters || !rank(p, view).some((x) => x.story.id === p.unread && x.matches.length)) p.unread = '';
  return { p, view };
}

export function due(p, view, now, offset) {
  if (!Number.isInteger(offset) || offset < -840 || offset > 840) return;
  const hour = new Date(now - offset * 60000).getUTCHours();
  if (!p.letters || p.unread || hour < 8 || hour >= 22 || (p.last && now - p.last < p.gap * day)) return;
  return rank(p, view).find(
    (x) => x.matches.length && ![...p.sent, ...p.saved, ...p.read].includes(x.story.id)
  )?.story.id;
}

const without = (list, v) => list.filter((x) => x !== v);
const add = (list, v) => [v, ...without(list, v)];
function requireValue(ok, status = 400) {
  if (!ok) throw Object.assign(new Error(status === 409 ? 'stale' : 'invalid'), { status });
}

// Closed command list. Identity, clock, source notes, derived fields and revision are never client-supplied.
export function change(notes, settings, cmd, now = Date.now()) {
  const { p, view } = snapshot(notes, settings, now);
  requireValue(cmd && Number.isSafeInteger(cmd.rev));
  requireValue(cmd.rev === p.rev, 409);
  const { type, value, id } = cmd;
  switch (type) {
    case 'learn':
    case 'chat':
    case 'letters':
      requireValue(typeof value === 'boolean');
      p[type] = value;
      break;
    case 'style':
      requireValue(value === '' || styles.includes(value));
      p.style = value;
      break;
    case 'pin':
    case 'exclude':
    case 'restore':
      requireValue(topics.includes(value));
      p.pinned = (type === 'pin' ? add : without)(p.pinned, value);
      p.excluded = (type === 'exclude' ? add : without)(p.excluded, value);
      p.unread = '';
      break;
    case 'clear':
      requireValue(value === true);
      Object.assign(p, {
        learn: false,
        chat: false,
        letters: false,
        style: '',
        excluded: [],
        pinned: [],
        unread: '',
      });
      break;
    case 'gap':
      requireValue([1, 3].includes(value));
      p.gap = value;
      break;
    case 'check': {
      const pick = due(p, view, now, cmd.offset);
      if (!pick) return settings;
      p.unread = pick;
      p.sent = add(p.sent, pick);
      p.last = now;
      break;
    }
    case 'read':
    case 'saved':
    case 'hidden':
      requireValue(stories.some((s) => s.id === id) && typeof value === 'boolean');
      if (id === p.unread) p.unread = '';
      p[type] = (value ? add : without)(p[type], id);
      break;
    case 'star': {
      requireValue(
        typeof id === 'string' &&
          typeof value === 'boolean' &&
          Boolean(cmd.title) &&
          typeof cmd.version === 'string'
      );
      const targets = notes.filter((n) => valid(n) && titleOf(n) === cmd.title);
      const n = targets[0];
      requireValue(
        targets.length === 1 &&
          n.id === id &&
          noteVersion(n) === cmd.version &&
          p.stars.includes(id) !== value,
        409
      );
      p.stars = (value ? add : without)(p.stars, id);
      break;
    }
    default:
      requireValue(false);
  }
  p.rev++;
  return snapshot(notes, p, now).p;
}

// Account notes have server revision timestamps. Guest notes stay on-device.
export const noteVersion = (n) => (n.updatedAt ? new Date(n.updatedAt).toISOString() : n.content);

// A turn proposes at most one action. Writing a bookmark is a separate confirmed command.
const paths = {
  思库: '/siku',
  思链: '/sichain',
  我的档案: '/portrait',
  我的个人档案: '/portrait',
  个人档案: '/portrait',
  拾思来信: '/letters',
  来信: '/letters',
  待整理: '/inbox',
};
export function route(text) {
  const v = text.trim().replace(/[。！!]+$/, '');
  if (
    !v ||
    /不要保存|不要记|别记|不用记|别存|不要存|别保存|取消记录|不许记|^取消|^算了|^(?:别|不要|不用|请勿)(?:收藏|打开)/.test(
      v
    )
  )
    return { kind: 'stop' };
  const nav = v.match(/^(?:请)?(?:帮我)?(?:打开|查看|进入)([^，。！？]+)$/);
  if (nav && Object.hasOwn(paths, nav[1])) return { kind: 'go', path: paths[nav[1]] };
  const star = v.match(/^(?:请)?(?:帮我)?收藏(?:笔记)?《([^《》\n]{1,20})》$/);
  if (star) return { kind: 'star', title: star[1] };
  if (
    /删除|清空|删掉|转发|发布|发给|发到|发送|上传|分享|改权限|提醒我|帮我操作|订阅|打开|归档|同步|覆盖|定个闹钟|处理一下|那件事|上次那个|帮我关掉|^进入/.test(
      v
    )
  )
    return { kind: 'clarify' };
  // Real transcripts often omit book-title punctuation. The caller still requires exact uniqueness and confirmation.
  const spoken = v.match(/^(?:请)?帮我收藏([^《》！？?，,。]{1,20})$/);
  if (spoken) return { kind: 'star', title: spoken[1] };
  if (v.includes('收藏')) return { kind: 'clarify' };
  const explicit = /^(?:请)?(?:帮我)?(?:记一?下|记住|记录|存一条|写下|记个|保存一下)/.test(v);
  const ask =
    /[？?]|为什么|怎么|什么|哪[些里个天儿种]|几[点时号天]|多久|谁|多少|能否|如何|是不是|[吗么呢]$|帮我查|帮我找|请问|查一下|找一下|推荐一下|有什么|有没有|建议我|能不能|可不可以/.test(
      v
    );
  if (ask) return { kind: explicit ? 'clarify' : 'ask' };
  if (/^我(?:今天|现在|此刻)?(?:有点累|想安静|精力不错|想探索)(?:一会儿)?(?:[，,]想安静一会儿)?$/.test(v))
    return { kind: 'moment' };
  if (!explicit && /帮我|请你|给我|麻烦|^请|^把|^设置|^关闭|^查看/.test(v)) return { kind: 'clarify' };
  if (
    explicit
      ? v.length > 5
      : v.length > 6 &&
        /我发现|我觉得|我想|我意识到|我学会|今天|刚才|原来|最近|明天|这次我|我的感悟|我的心得|我打算|我终于|想通了|决定|今晚|我感到/.test(
          v
        )
  )
    return { kind: 'record' };
  return { kind: 'clarify' };
}

const suggestions = {
  散步: [
    '沿熟悉的小路走一圈，留意光落在了哪里。',
    '回来用一句话记下那束光。',
    '坐在窗边，看一会儿外面的光。',
  ],
  写作: ['跳过开头，先写下最清晰的画面。', '给这个画面加上一个声音。', '只记一个此刻想到的词。'],
  阅读: ['翻开手边的书，读两页。', '挑一句最喜欢的话，用自己的话复述。', '翻一页，读到喜欢的那句就停。'],
  摄影: ['找一扇窗，拍下光和影交界的地方。', '换个角度再拍一张。', '从相册里挑一张喜欢的照片看看。'],
};
export function answer(text, notes, { p, view }, skipOnce = false, moment = '') {
  if (/十分钟|10分钟|推荐|建议我|能做点什么/.test(text)) {
    const use = p.chat && !skipOnce;
    const topic = use && view.interests[0];
    const quiet = use && /累|安静/.test(moment);
    const steps = topic && suggestions[topic];
    const result = !steps
      ? quiet
        ? '找个舒服的位置，安静坐一会儿。'
        : '用八分钟试一件想做的小事，再用两分钟记下想继续做的部分。'
      : quiet
      ? steps[2]
      : view.style === styles[1]
      ? '前七分钟，' + steps[0] + '\n最后三分钟，' + steps[1]
      : steps[0];
    return {
      text: result,
      ids: [],
      why: [topic, quiet && '本次近况'].filter(Boolean).join(' · ') || '通用建议',
    };
  }
  const keywords = [
    ...new Set(
      text
        .replace(/以前|之前|如何|什么|怎么|一下|请问|帮我|哪[里些]|[我的是了吗呢？?，,。]/g, ' ')
        .match(/(?=.)[\p{L}\d]+/gu)
        ?.flatMap((w) => Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2))) ?? []
    ),
  ];
  const hits = notes
    .filter(valid)
    .map((n) => ({ n, score: keywords.filter((k) => plain(n.content).includes(k)).length }))
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return {
    text: hits.length
      ? '你曾记下「' + plain(hits[0].n.content).slice(0, 120) + '」'
      : '没有找到有依据的回答。试试说出笔记里的关键词。',
    ids: hits.map((x) => x.n.id),
    why: '本机笔记检索',
  };
}
