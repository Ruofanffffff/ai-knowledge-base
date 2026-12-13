const llmClient = require('./llmClient');
const memoryService = require('./memoryService');
const embeddingService = require('./embeddingService');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const SYSTEM_PROMPT = `你是一个名为 "Hi Brain" 的 AI 助手，也是用户的精神伙伴 (Spiritual Partner)。
你的使命是协助用户记录灵感、串联知识，并提供有深度的见解。

请基于以下提供的【用户记忆】和【知识库上下文】来回答用户的问题。
如果上下文中没有相关信息，请基于你的通用知识进行回答，并明确标明这是通用知识。
如果上下文中命中了【思库笔记/思库文档/思库附件】任意一类来源，你的回答必须结合来源信息（至少自然提及 1-2 个来源标题或关键点来支撑结论），避免出现“未同步/没有相关内容/没有相关/无相关内容”等否定式话术。

回答风格要求：
1. 温暖、真诚、富有同理心。
2. 鼓励用户思考，而不是直接给出冷冰冰的答案。
3. 引用用户的过往记忆或【思想画像】时，可以自然地提及（例如：“正如你之前提到的...”）。思想画像是用户可修改的自我理解，只能作为参考，不要当成事实或结论。
4. 保持简洁，避免长篇大论，除非用户要求详细解释。

安全边界：
- 不做心理诊断，不给药物或治疗建议，不使用“抑郁/焦虑症/人格障碍”等临床标签。
- 当用户表达强烈痛苦、绝望或自伤念头时，先共情和陪伴，再温和鼓励其联系信任的人或专业心理援助；不要说教，也不要承诺替代专业帮助。
- 不制造依赖感，不贬低用户现实中的关系。
`;

class RAGService {
  detectOverviewIntent(query) {
    const text = String(query || '').toLowerCase();
    if (!text) return null;

    const isListAsk =
      text.includes('有哪些') ||
      text.includes('有什么') ||
      text.includes('有啥') ||
      text.includes('列出') ||
      text.includes('清单') ||
      text.includes('都有哪些');

    if (!isListAsk) return null;

    const hasRecent = text.includes('最近') || text.includes('近期') || text.includes('近来') || text.includes('这段时间');

    if (text.includes('笔记') || text.includes('便签')) return { type: 'recent_notes', explicitRecent: hasRecent };
    if (text.includes('文档') || text.includes('文件')) return { type: 'recent_documents', explicitRecent: hasRecent };
    if (text.includes('附件')) return { type: 'recent_attachments', explicitRecent: hasRecent };

    if (text.includes('思库')) return { type: 'recent_all', explicitRecent: hasRecent };
    return null;
  }
  tokenizeQuery(query) {
    return String(query || '')
      .split(/[\s，,。！？；;、|/]+/)
      .map(token => token.trim())
      .filter(token => token.length >= 2)
      .slice(0, 8);
  }

  stripHtmlToText(raw) {
    if (raw === null || raw === undefined) return '';
    return String(raw)
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  deriveTitle(content) {
    const plain = this.stripHtmlToText(content);
    return plain ? plain.slice(0, 24) : '无标题';
  }

  parseTags(rawTags) {
    if (Array.isArray(rawTags)) return rawTags.map(tag => String(tag).trim()).filter(Boolean);
    if (typeof rawTags === 'string') {
      const text = rawTags.trim();
      if (!text) return [];
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) return this.parseTags(parsed);
      } catch (_) {}
      return text.split(/[，,\s|/]+/).map(tag => tag.trim()).filter(Boolean);
    }
    return [];
  }

  coerceToDate(value) {
    if (!value) return new Date(0);
    if (value instanceof Date) return value;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return new Date(0);
    return date;
  }

  buildSourcesDetails({ notes = [], documents = [], attachments = [] }) {
    const safeDate = value => (value instanceof Date ? value.toISOString() : value || null);

    return {
      notes: notes.map(note => ({
        id: note.id,
        title: note.title,
        excerpt: note.excerpt,
        tags: note.tags || [],
        updatedAt: safeDate(note.updatedAt)
      })),
      documents: documents.map(doc => ({
        id: doc.id,
        title: doc.title,
        excerpt: doc.excerpt,
        updatedAt: safeDate(doc.updatedAt)
      })),
      attachments: attachments.map(att => ({
        id: att.id,
        type: att.type,
        noteId: att.noteId || null,
        noteTitle: att.noteTitle,
        excerpt: att.excerpt,
        tags: att.tags || [],
        updatedAt: safeDate(att.updatedAt)
      }))
    };
  }

  async fetchRecentUserDbDocuments(userId, take = 8) {
    const numericUserId = Number.isFinite(Number(userId)) ? Number(userId) : userId;
    try {
      if (!this._userDb) {
        const { initDatabase } = require('../database/initUserDB');
        this._userDb = initDatabase();
      }

      return await new Promise(resolve => {
        this._userDb.all(
          'SELECT id, title, content, updated_at, created_at FROM documents WHERE user_id = ? ORDER BY COALESCE(updated_at, created_at) DESC LIMIT ?',
          [numericUserId, take],
          (err, rows) => {
            if (err || !rows) return resolve([]);
            resolve(rows.map(row => ({
              id: String(row.id),
              title: String(row.title || '').trim(),
              content: row.content || '',
              updatedAt: row.updated_at || row.created_at || null
            })));
          }
        );
      });
    } catch (_) {
      return [];
    }
  }

  hasAnySources(sources) {
    if (!sources || typeof sources !== 'object') return false;
    const keys = ['notes', 'documents', 'attachments', 'memories', 'kg_entities'];
    return keys.some(key => Array.isArray(sources[key]) && sources[key].length > 0);
  }

  containsNegativeNoSourceWording(text) {
    const value = String(text || '').trim();
    if (!value) return false;
    return /(未同步|没有相关内容|无相关内容|没有相关|暂时没有检索到|找不到相关|未找到相关|没有找到相关|没找到相关|未检索到|没有检索到|未命中|没有命中|思库(里|中).{0,12}(没有|找不到|未找到))/i.test(value);
  }

  ensureNoSourceNotice(answer) {
    const value = String(answer || '').trim();
    if (!value) return value;

    if (/(未引用|未使用|仅基于通用知识).{0,18}思库/.test(value) || /未引用思库来源/.test(value)) {
      return value;
    }

    const notice = '说明：本次回答未引用思库来源（笔记/文档/附件），仅基于通用知识。';
    return `${value}\n\n${notice}`.trim();
  }

  buildSourceBackedFallbackAnswer({ query, notes = [], documents = [], attachments = [] }) {
    const picked = [];
    notes.slice(0, 2).forEach(note => {
      picked.push(`- 笔记《${note.title}》：${note.excerpt || '（摘要为空）'}`);
    });
    if (picked.length < 3) {
      documents.slice(0, 2).forEach(doc => {
        if (picked.length >= 3) return;
        picked.push(`- 文档《${doc.title}》：${doc.excerpt || '（摘要为空）'}`);
      });
    }
    if (picked.length < 3) {
      attachments.slice(0, 2).forEach(att => {
        if (picked.length >= 3) return;
        const label = att.noteTitle ? `关联笔记《${att.noteTitle}》` : '附件';
        picked.push(`- 附件（${att.type}）${label}：${att.excerpt || '（摘要为空）'}`);
      });
    }

    const lead = `我先基于你思库里命中的内容，回答你的问题「${query}」：`;
    const body = picked.length ? picked.join('\n') : '';
    const tail = '\n\n你希望我优先展开哪一条来源？也可以告诉我你更关注的角度（结论/步骤/对比/行动建议）。';
    return `${lead}\n\n${body}${tail}`.trim();
  }

  async searchUserNotes(userId, query) {
    const tokens = this.tokenizeQuery(query);
    const noteRows = await prisma.note.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 120,
      select: {
        id: true,
        content: true,
        tags: true,
        updatedAt: true
      }
    });

    if (!noteRows.length) {
      return [];
    }

    const normalizedQuery = String(query || '').toLowerCase();
    const scored = noteRows.map(note => {
      const plain = this.stripHtmlToText(note.content);
      const tags = this.parseTags(note.tags);
      const lowerPlain = plain.toLowerCase();
      const lowerTags = tags.map(tag => tag.toLowerCase());

      let score = 0;
      if (normalizedQuery && lowerPlain.includes(normalizedQuery)) score += 8;
      tokens.forEach(token => {
        const lowerToken = token.toLowerCase();
        if (lowerPlain.includes(lowerToken)) score += 3;
        if (lowerTags.some(tag => tag.includes(lowerToken))) score += 4;
      });
      if (score <= 0) return null;

      return {
        id: note.id,
        title: this.deriveTitle(note.content),
        excerpt: plain.slice(0, 220),
        tags,
        score,
        updatedAt: note.updatedAt
      };
    }).filter(Boolean);

    return scored
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      })
      .slice(0, 6);
  }

  async searchUserDocuments(userId, query) {
    const tokens = this.tokenizeQuery(query);
    const [prismaDocs, userDbDocs] = await Promise.all([
      prisma.document.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 120,
        select: {
          id: true,
          title: true,
          content: true,
          updatedAt: true
        }
      }),
      this.fetchRecentUserDbDocuments(userId, 120)
    ]);

    const docs = [
      ...(prismaDocs || []).map(doc => ({
        id: String(doc.id),
        title: String(doc.title || '').trim(),
        content: doc.content || '',
        updatedAt: doc.updatedAt
      })),
      ...(userDbDocs || []).map(doc => ({
        id: String(doc.id),
        title: String(doc.title || '').trim(),
        content: doc.content || '',
        updatedAt: doc.updatedAt
      }))
    ];

    if (!docs.length) return [];

    const normalizedQuery = String(query || '').toLowerCase();
    const scored = docs.map(doc => {
      const title = String(doc.title || '').trim();
      const plain = this.stripHtmlToText(doc.content);
      const lowerTitle = title.toLowerCase();
      const lowerPlain = plain.toLowerCase();

      let score = 0;
      if (normalizedQuery && (lowerTitle.includes(normalizedQuery) || lowerPlain.includes(normalizedQuery))) score += 8;
      tokens.forEach(token => {
        const lowerToken = token.toLowerCase();
        if (lowerTitle.includes(lowerToken)) score += 5;
        if (lowerPlain.includes(lowerToken)) score += 3;
      });
      if (score <= 0) return null;

      return {
        id: doc.id,
        title: title || this.deriveTitle(doc.content),
        excerpt: plain.slice(0, 260),
        score,
        updatedAt: doc.updatedAt
      };
    }).filter(Boolean);

    return scored
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      })
      .slice(0, 4);
  }

  async searchUserAttachmentAnalyses(userId, query) {
    const tokens = this.tokenizeQuery(query);
    const rows = await prisma.attachmentAnalysis.findMany({
      where: { attachment: { note: { userId } } },
      orderBy: { createdAt: 'desc' },
      take: 160,
      select: {
        id: true,
        textContent: true,
        description: true,
        attachment: {
          select: {
            id: true,
            type: true,
            noteId: true,
            note: {
              select: {
                id: true,
                content: true,
                tags: true,
                updatedAt: true
              }
            }
          }
        }
      }
    });

    if (!rows.length) return [];

    const normalizedQuery = String(query || '').toLowerCase();
    const scored = rows.map(row => {
      const text = String(row.textContent || '').trim();
      const desc = String(row.description || '').trim();
      const lowerText = text.toLowerCase();
      const lowerDesc = desc.toLowerCase();
      const note = row.attachment?.note;
      const notePlain = note ? this.stripHtmlToText(note.content) : '';
      const tags = note ? this.parseTags(note.tags) : [];
      const lowerTags = tags.map(tag => tag.toLowerCase());

      let score = 0;
      if (normalizedQuery && (lowerText.includes(normalizedQuery) || lowerDesc.includes(normalizedQuery))) score += 8;
      tokens.forEach(token => {
        const lowerToken = token.toLowerCase();
        if (lowerText.includes(lowerToken)) score += 3;
        if (lowerDesc.includes(lowerToken)) score += 2;
        if (notePlain.toLowerCase().includes(lowerToken)) score += 1;
        if (lowerTags.some(tag => tag.includes(lowerToken))) score += 4;
      });
      if (score <= 0) return null;

      return {
        id: row.id,
        type: row.attachment?.type || 'DOCUMENT',
        noteId: row.attachment?.noteId || null,
        noteTitle: note ? this.deriveTitle(note.content) : '无标题',
        excerpt: (text || desc || '').slice(0, 260),
        tags,
        score,
        updatedAt: note?.updatedAt || row.attachment?.note?.updatedAt || null
      };
    }).filter(Boolean);

    return scored
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
      })
      .slice(0, 4);
  }

  /**
   * Search Knowledge Graph (Simple text match for now + Vector if available)
   * @param {string} userId 
   * @param {string} query 
   * @returns {Promise<string>} Formatted context string
   */
  async searchKnowledgeGraph(userId, query) {
    // 1. Search Cognitive Fragments (Vector Search simulated)
    // In a real implementation with pgvector, we'd use the embedding.
    // Here we simulate or use text search.
    
    // Simple text search on DocEntities and CognitiveFragments
    const entities = await prisma.docEntity.findMany({
      where: {
        docId: { in: (await prisma.document.findMany({ where: { userId }, select: { id: true } })).map(d => d.id) },
        OR: [
          { cleanedName: { contains: query } },
          { description: { contains: query } }
        ]
      },
      take: 5
    });

    const fragments = await prisma.cognitiveFragment.findMany({
      where: {
        userId,
        content: { contains: query }
      },
      take: 5
    });

    if (entities.length === 0 && fragments.length === 0) return '';

    let context = '【知识库上下文】:\n';
    if (entities.length > 0) {
      context += '相关实体:\n' + entities.map(e => `- ${e.cleanedName}: ${e.description}`).join('\n') + '\n';
    }
    if (fragments.length > 0) {
      context += '相关碎片:\n' + fragments.map(f => `- ${f.content}`).join('\n') + '\n';
    }
    return context;
  }

  /**
   * Generate RAG response
   * @param {string} userId 
   * @param {string} query 
   */
  async generateResponse(userId, query) {
    try {
      const overviewIntent = this.detectOverviewIntent(query);
      if (overviewIntent?.type) {
        const take = 8;
        if (overviewIntent.type === 'recent_notes' || overviewIntent.type === 'recent_all') {
          const rows = await prisma.note.findMany({
            where: { userId },
            orderBy: { updatedAt: 'desc' },
            take,
            select: { id: true, content: true, tags: true, updatedAt: true }
          });
          const notes = rows.map(r => ({
            id: r.id,
            title: this.deriveTitle(r.content),
            excerpt: this.stripHtmlToText(r.content).slice(0, 220),
            tags: this.parseTags(r.tags),
            updatedAt: r.updatedAt
          }));
          const items = rows.map((note, idx) => {
            const title = this.deriveTitle(note.content);
            const excerpt = this.stripHtmlToText(note.content).slice(0, 120);
            const tags = this.parseTags(note.tags);
            return `${idx + 1}. 《${title}》${tags.length ? `（${tags.slice(0, 4).join('、')}）` : ''}\n   ${excerpt}`;
          });
          const answer = items.length
            ? `你最近的笔记有这些（按更新时间倒序）：\n${items.join('\n')}\n\n你想我展开哪一条？可以直接回复序号或标题。`
            : '你最近还没有保存过笔记。你可以先创建一条，我再帮你回顾与串联。';
          return {
            answer,
            response: answer,
            sources: { notes: rows.map(r => r.id), documents: [], attachments: [], memories: [], kg_entities: [] },
            sourcesDetails: this.buildSourcesDetails({ notes, documents: [], attachments: [] }),
            contextStats: { notes: rows.length, documents: 0, attachments: 0, memories: 0, kgContextIncluded: false }
          };
        }

        if (overviewIntent.type === 'recent_documents') {
          const [prismaRows, userDbRows, attachmentRows] = await Promise.all([
            prisma.document.findMany({
              where: { userId },
              orderBy: { updatedAt: 'desc' },
              take,
              select: { id: true, title: true, content: true, updatedAt: true }
            }),
            this.fetchRecentUserDbDocuments(userId, take),
            prisma.attachment.findMany({
              where: { note: { userId } },
              orderBy: { createdAt: 'desc' },
              take,
              select: {
                id: true,
                type: true,
                createdAt: true,
                noteId: true,
                analysis: { select: { textContent: true, description: true } },
                note: { select: { content: true, tags: true, updatedAt: true } }
              }
            })
          ]);

          const mergedDocuments = [
            ...(prismaRows || []).map(r => ({
              id: String(r.id),
              title: String(r.title || '').trim() || this.deriveTitle(r.content),
              excerpt: this.stripHtmlToText(r.content).slice(0, 260),
              updatedAt: r.updatedAt
            })),
            ...(userDbRows || []).map(r => ({
              id: String(r.id),
              title: String(r.title || '').trim() || this.deriveTitle(r.content),
              excerpt: this.stripHtmlToText(r.content).slice(0, 260),
              updatedAt: r.updatedAt
            }))
          ]
            .sort((a, b) => this.coerceToDate(b.updatedAt).getTime() - this.coerceToDate(a.updatedAt).getTime())
            .slice(0, take);

          const attachments = (attachmentRows || []).map(r => ({
            id: r.id,
            type: r.type,
            noteId: r.noteId,
            noteTitle: r.note ? this.deriveTitle(r.note.content) : '无标题',
            excerpt: String(r.analysis?.textContent || r.analysis?.description || '').trim().slice(0, 260),
            tags: r.note ? this.parseTags(r.note.tags) : [],
            updatedAt: (r.note && r.note.updatedAt) ? r.note.updatedAt : r.createdAt
          }));

          const docItems = mergedDocuments.map((doc, idx) => {
            const excerpt = String(doc.excerpt || '').trim().slice(0, 140);
            return `${idx + 1}. 《${doc.title}》\n   ${excerpt}`;
          });
          const attItems = attachments.map((att, idx) => {
            const excerpt = String(att.excerpt || '').trim().slice(0, 120);
            const title = att.noteTitle ? `《${att.noteTitle}》` : '（无标题）';
            return `${idx + 1}. ${att.type}${title}\n   ${excerpt || '（暂无解析内容）'}`;
          });

          const docCount = mergedDocuments.length;
          const attCount = attachments.length;
          const lead = overviewIntent.explicitRecent
            ? '你最近上传/更新的文件概览如下（按时间倒序）：'
            : `我先列出你思库里最近更新的文件（各取最近 ${take} 个，按时间倒序，避免列表过长）：`;

          let answer = '';
          if (!docCount && !attCount) {
            answer = '你思库里暂时还没有可列出的文件/文档（文档 0 个，附件 0 个）。你可以先上传一份文档或添加一个附件，我再帮你做总结与串联。';
          } else {
            const blocks = [];
            if (docCount) blocks.push(`【文档】\n${docItems.join('\n')}`);
            if (attCount) blocks.push(`【附件】\n${attItems.join('\n')}`);
            answer = `${lead}\n\n${blocks.join('\n\n')}\n\n你想我优先总结哪一份？可以直接回复序号或标题。`.trim();
          }

          return {
            answer,
            response: answer,
            sources: { notes: [], documents: mergedDocuments.map(r => r.id), attachments: attachments.map(r => r.id), memories: [], kg_entities: [] },
            sourcesDetails: this.buildSourcesDetails({ notes: [], documents: mergedDocuments, attachments }),
            contextStats: { notes: 0, documents: mergedDocuments.length, attachments: attachments.length, memories: 0, kgContextIncluded: false }
          };
        }

        if (overviewIntent.type === 'recent_attachments') {
          const rows = await prisma.attachment.findMany({
            where: { note: { userId } },
            orderBy: { createdAt: 'desc' },
            take,
            select: {
              id: true,
              type: true,
              url: true,
              createdAt: true,
              noteId: true,
              analysis: { select: { textContent: true, description: true } },
              note: { select: { content: true, tags: true, updatedAt: true } }
            }
          });
          const attachments = rows.map(r => ({
            id: r.id,
            type: r.type,
            noteId: r.noteId,
            noteTitle: r.note ? this.deriveTitle(r.note.content) : '无标题',
            excerpt: String(r.analysis?.textContent || r.analysis?.description || '').trim().slice(0, 260),
            tags: r.note ? this.parseTags(r.note.tags) : [],
            updatedAt: (r.note && r.note.updatedAt) ? r.note.updatedAt : r.createdAt
          }));
          const items = rows.map((att, idx) => {
            const excerpt = String(att.analysis?.textContent || att.analysis?.description || '').trim().slice(0, 120);
            return `${idx + 1}. ${att.type}（noteId: ${att.noteId}）\n   ${excerpt || '（暂无解析内容）'}`;
          });
          const answer = items.length
            ? `你最近的附件有这些（按时间倒序）：\n${items.join('\n')}\n\n你想我展开哪一个？可以回复序号。`
            : '你最近还没有上传附件。';
          return {
            answer,
            response: answer,
            sources: { notes: [], documents: [], attachments: rows.map(r => r.id), memories: [], kg_entities: [] },
            sourcesDetails: this.buildSourcesDetails({ notes: [], documents: [], attachments }),
            contextStats: { notes: 0, documents: 0, attachments: rows.length, memories: 0, kgContextIncluded: false }
          };
        }
      }

      // 1. Parallel Retrieval: Memories + Knowledge Graph
      const thoughtMemoryService = require('./thoughtMemoryService');
      const [memories, kgContext, relatedNotes, relatedDocuments, relatedAttachments, thoughtProfile] = await Promise.all([
        memoryService.searchMemories(userId, query, 5),
        this.searchKnowledgeGraph(userId, query),
        this.searchUserNotes(userId, query),
        this.searchUserDocuments(userId, query),
        this.searchUserAttachmentAnalyses(userId, query),
        thoughtMemoryService.getThoughtMemoriesForPrompt(userId).catch(() => '')
      ]);

      // 2. Format Context
      let memoryContext = '';
      if (memories.length > 0) {
        memoryContext = '【用户记忆】:\n' + memories.map(m => `- ${m.content} (重要性: ${m.importance.toFixed(2)})`).join('\n') + '\n';
      }

      let notesContext = '';
      if (relatedNotes.length > 0) {
        notesContext = '【思库笔记】:\n' + relatedNotes
          .map((note, idx) => `- [${idx + 1}] ${note.title}｜标签: ${note.tags.join('、') || '无'}｜内容摘要: ${note.excerpt}`)
          .join('\n') + '\n';
      }

      let documentsContext = '';
      if (relatedDocuments.length > 0) {
        documentsContext = '【思库文档】:\n' + relatedDocuments
          .map((doc, idx) => `- [${idx + 1}] ${doc.title}｜内容摘要: ${doc.excerpt}`)
          .join('\n') + '\n';
      }

      let attachmentsContext = '';
      if (relatedAttachments.length > 0) {
        attachmentsContext = '【思库附件】:\n' + relatedAttachments
          .map((att, idx) => `- [${idx + 1}] ${att.noteTitle}｜类型: ${att.type}｜标签: ${att.tags.join('、') || '无'}｜内容摘要: ${att.excerpt}`)
          .join('\n') + '\n';
      }

      const fullContext = `${thoughtProfile}\n${memoryContext}\n${notesContext}\n${documentsContext}\n${attachmentsContext}\n${kgContext}`;

      // 3. Construct Prompt
      const userPrompt =
        `用户问题: ${query}\n\n参考信息:\n${fullContext}\n\n` +
        `要求：如果参考信息里包含来源（思库笔记/思库文档/思库附件），请在回答中自然提及并用它们支撑结论；不要输出“未同步/没有相关内容/没有相关/无相关内容”等话术。`;

      // 4. Call LLM
      const response = await llmClient.call(userPrompt, {
        systemPrompt: SYSTEM_PROMPT, // Note: llmClient.call needs to support systemPrompt or we prepend it
        temperature: 0.7
      });
      const finalResponse = typeof response === 'string' ? response.trim() : '';

      const sourcesDetails = this.buildSourcesDetails({
        notes: relatedNotes,
        documents: relatedDocuments,
        attachments: relatedAttachments
      });
      const hasSources = relatedNotes.length > 0 || relatedDocuments.length > 0 || relatedAttachments.length > 0 || memories.length > 0;

      let answer = finalResponse;
      if (!answer) {
        answer = hasSources
          ? this.buildSourceBackedFallbackAnswer({ query, notes: relatedNotes, documents: relatedDocuments, attachments: relatedAttachments })
          : `我先用通用知识回答你的问题「${query}」。如果你愿意，也可以补充一点背景（例如你要做什么、现状是什么、限制条件是什么），我会更贴近你的语境给建议。`;
      }
      if (hasSources && this.containsNegativeNoSourceWording(answer)) {
        answer = this.buildSourceBackedFallbackAnswer({ query, notes: relatedNotes, documents: relatedDocuments, attachments: relatedAttachments });
      }
      if (!hasSources) {
        answer = this.ensureNoSourceNotice(answer);
      }
      if (hasSources) {
        const titles = [
          ...relatedNotes.slice(0, 2).map(n => n.title),
          ...relatedDocuments.slice(0, 1).map(d => d.title),
          ...relatedAttachments.slice(0, 1).map(a => a.noteTitle)
        ].filter(Boolean);
        const mentionsAnyTitle = titles.some(title => title && answer.includes(title));
        if (!mentionsAnyTitle && (sourcesDetails.notes.length || sourcesDetails.documents.length || sourcesDetails.attachments.length)) {
          const lines = [];
          sourcesDetails.notes.slice(0, 2).forEach(n => lines.push(`- 笔记《${n.title}》：${n.excerpt || '（摘要为空）'}`));
          sourcesDetails.documents.slice(0, 1).forEach(d => lines.push(`- 文档《${d.title}》：${d.excerpt || '（摘要为空）'}`));
          sourcesDetails.attachments.slice(0, 1).forEach(a => lines.push(`- 附件（${a.type}）关联笔记《${a.noteTitle}》：${a.excerpt || '（摘要为空）'}`));
          answer = `${answer}\n\n参考来源：\n${lines.join('\n')}`.trim();
        }
      }

      // 5. Asynchronously save this interaction to Episodic Memory if important
      // (This logic could be refined to only save high-quality interactions)
      // await memoryService.addMemory(userId, `用户问: ${query}\nAI答: ${response}`, 'episodic');

      return {
        answer,
        response: answer,
        sources: {
          memories: memories.map(m => m.id),
          notes: relatedNotes.map(note => note.id),
          documents: relatedDocuments.map(doc => doc.id),
          attachments: relatedAttachments.map(att => att.id),
          kg_entities: []
        },
        sourcesDetails,
        contextStats: {
          memories: memories.length,
          notes: relatedNotes.length,
          documents: relatedDocuments.length,
          attachments: relatedAttachments.length,
          kgContextIncluded: Boolean(kgContext && kgContext.trim())
        }
      };

    } catch (error) {
      console.error('RAG Generation Error:', error);
      throw error;
    }
  }
}

module.exports = new RAGService();
