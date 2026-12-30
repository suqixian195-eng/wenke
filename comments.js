/* 北艺汉语言2414 · 科目学习心得评论区组件
 * 特性：
 * - 按科目独立分区（guhan / xiandai / mayuan），不影响任何原有题库与学习内容
 * - 严格限制单次评论不超过 300 字（实时计数 + 提交校验）
 * - 内置敏感词、辱骂及不良信息过滤（含去空格/符号/全角归一化防绕过）
 * - 防刷屏冷却保护，自动适配浅色/深色主题
 */
(function () {
  const mount = document.getElementById('beiyi-comments');
  if (!mount) return;

  const subjectId = mount.getAttribute('data-subject') || 'general';
  const subjectName = mount.getAttribute('data-subject-name') || '本科目';
  const STORAGE_KEY = 'beiyi2414_comments_' + subjectId + '_v1';
  const MAX_LEN = 300;
  const COOLDOWN_MS = 8000;

  // 敏感词与不良信息拦截词库（涵盖辱骂、低俗色情、赌博诈骗、暴力违禁等）
  const BANNED_WORDS = [
    // 常见辱骂与人身攻击
    '傻逼', '煞笔', '沙比', '傻b', 'sb', 'nmsl', 'cnm', 'tmd', 'nmb', 'wdnmd', 'rnm',
    '妈的', '他妈的', '她妈的', '操你', '草你', '肏你', '日你', '滚蛋', '去死', '死全家',
    '废物', '垃圾人', '智障', '脑残', '弱智', '白痴', '蠢货', '混蛋', '王八蛋', '畜生',
    '狗东西', '贱人', '婊子', '荡妇', '杂种', '孽障', '傻缺', '二百五', '神经病',
    'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'slut', 'whore', 'dick', 'pussy',
    // 色情低俗
    '色情', '淫秽', '约炮', '一夜情', '裸聊', '嫖娼', '卖淫', '黄片', 'av女优', '成人网',
    '做爱', '性交', '强奸', '迷药', '春药', '情色', 'porn', 'xxx',
    // 赌博、诈骗、违禁与暴力
    '赌博', '网赌', '博彩', '六合彩', '时时彩', '代考', '枪手', '作弊器', '办证', '假证',
    '冰毒', '海洛因', '大麻', '摇头丸', '吸毒', '贩毒', '传销', '洗钱', '刷单兼职',
    '自杀教程', '炸弹制作', '枪支买卖', '恐怖袭击', '法轮功', '反动', '台独', '港独', '藏独', '疆独'
  ];

  // 不良外链/引流特征正则
  const SPAM_PATTERNS = [
    /(https?:\/\/|www\.)\S+/i,
    /(加微|加v|vx|weixin|qq群|扣扣群)\s*[:：]?\s*[a-z0-9_-]{4,}/i
  ];

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .replace(/[\s\-_.*·•,~!@#$%^&()+=\[\]{}|\\;:'"<>/?，。！？、；：“”‘’（）【】《》]/g, '');
  }

  function checkContent(text) {
    const trimmed = text.trim();
    if (!trimmed) return { ok: false, msg: '请输入学习心得后再发表。' };
    if (trimmed.length > MAX_LEN) {
      return { ok: false, msg: '单次评论不能超过 ' + MAX_LEN + ' 个字（当前 ' + trimmed.length + ' 字）。' };
    }
    const norm = normalizeText(trimmed);
    for (let i = 0; i < BANNED_WORDS.length; i++) {
      const w = normalizeText(BANNED_WORDS[i]);
      if (w && norm.includes(w)) {
        return { ok: false, msg: '内容包含敏感词或不文明用语，已拦截。请文明交流，严禁辱骂和发布不良信息。' };
      }
    }
    for (let i = 0; i < SPAM_PATTERNS.length; i++) {
      if (SPAM_PATTERNS[i].test(trimmed)) {
        return { ok: false, msg: '为防止广告与不良信息，评论区禁止发布外部链接或引流联系方式。' };
      }
    }
    return { ok: true };
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTime(ts) {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function loadComments() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveComments(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  // Inject scoped styles
  const style = document.createElement('style');
  style.textContent = `
    #beiyi-comments {
      max-width: 1120px;
      margin: 28px auto 24px;
      padding: 0 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
    }
    .bc-card {
      background: var(--card-bg, var(--surface, #ffffff));
      color: var(--text, #1f242d);
      border: 1px solid var(--border, #e5ddd2);
      border-radius: 16px;
      padding: 22px 24px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06);
    }
    body.dark .bc-card, html[data-theme="dark"] .bc-card {
      background: #1a202a;
      color: #eef2f6;
      border-color: #2d3748;
    }
    .bc-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 12px;
    }
    .bc-header h2 {
      font-size: 18px;
      font-weight: 800;
      margin: 0;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .bc-count {
      font-size: 12.5px;
      padding: 2px 10px;
      border-radius: 999px;
      background: rgba(185, 28, 28, 0.1);
      color: #b91c1c;
      font-weight: 700;
    }
    body.dark .bc-count, html[data-theme="dark"] .bc-count {
      background: rgba(248, 113, 113, 0.16);
      color: #f87171;
    }
    .bc-notice {
      font-size: 12.5px;
      line-height: 1.6;
      padding: 10px 14px;
      border-radius: 10px;
      background: rgba(185, 28, 28, 0.06);
      border-left: 3px solid #b91c1c;
      color: var(--muted, #5d6675);
      margin-bottom: 16px;
    }
    body.dark .bc-notice, html[data-theme="dark"] .bc-notice {
      background: rgba(248, 113, 113, 0.1);
      color: #cbd5e1;
      border-left-color: #f87171;
    }
    .bc-form-row {
      display: flex;
      gap: 10px;
      margin-bottom: 10px;
      flex-wrap: wrap;
    }
    .bc-input, .bc-textarea {
      width: 100%;
      border: 1px solid var(--border, #d8d1c7);
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 14px;
      font-family: inherit;
      background: var(--bg, #faf8f5);
      color: inherit;
      outline: none;
      transition: border-color 0.15s ease;
    }
    body.dark .bc-input, body.dark .bc-textarea,
    html[data-theme="dark"] .bc-input, html[data-theme="dark"] .bc-textarea {
      background: #11161f;
      border-color: #334155;
      color: #eef2f6;
    }
    .bc-input:focus, .bc-textarea:focus {
      border-color: #b91c1c;
    }
    .bc-nick {
      max-width: 240px;
      flex: 1;
      min-width: 160px;
    }
    .bc-textarea {
      min-height: 92px;
      resize: vertical;
      margin-bottom: 10px;
    }
    .bc-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .bc-char-counter {
      font-size: 12.5px;
      color: var(--muted, #64748b);
      font-variant-numeric: tabular-nums;
    }
    .bc-char-counter.over {
      color: #dc2626;
      font-weight: 700;
    }
    .bc-submit {
      border: none;
      background: #b91c1c;
      color: #fff;
      font-size: 14px;
      font-weight: 700;
      padding: 8px 20px;
      border-radius: 10px;
      cursor: pointer;
      transition: opacity 0.15s ease;
    }
    .bc-submit:hover { opacity: 0.9; }
    .bc-msg {
      margin-top: 10px;
      font-size: 13px;
      padding: 8px 12px;
      border-radius: 8px;
      display: none;
    }
    .bc-msg.err {
      display: block;
      background: rgba(220, 38, 38, 0.1);
      color: #dc2626;
      border: 1px solid rgba(220, 38, 38, 0.25);
    }
    .bc-msg.ok {
      display: block;
      background: rgba(4, 120, 87, 0.1);
      color: #047857;
      border: 1px solid rgba(4, 120, 87, 0.25);
    }
    body.dark .bc-msg.err, html[data-theme="dark"] .bc-msg.err { color: #fca5a5; }
    body.dark .bc-msg.ok, html[data-theme="dark"] .bc-msg.ok { color: #6ee7b7; }
    .bc-list {
      margin-top: 18px;
      display: grid;
      gap: 12px;
    }
    .bc-item {
      padding: 14px 16px;
      border-radius: 12px;
      border: 1px solid var(--border, #e5ddd2);
      background: var(--bg, #faf8f5);
    }
    body.dark .bc-item, html[data-theme="dark"] .bc-item {
      background: #131822;
      border-color: #2a3444;
    }
    .bc-item-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
      font-size: 13px;
    }
    .bc-author {
      font-weight: 700;
      color: #b91c1c;
    }
    body.dark .bc-author, html[data-theme="dark"] .bc-author { color: #f87171; }
    .bc-time {
      font-size: 12px;
      color: var(--muted, #64748b);
    }
    .bc-body {
      font-size: 14px;
      line-height: 1.65;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .bc-del {
      border: none;
      background: transparent;
      color: var(--muted, #64748b);
      font-size: 12px;
      cursor: pointer;
      padding: 2px 6px;
      border-radius: 6px;
    }
    .bc-del:hover { color: #dc2626; background: rgba(220, 38, 38, 0.08); }
    .bc-empty {
      text-align: center;
      padding: 22px 12px;
      font-size: 13.5px;
      color: var(--muted, #64748b);
    }
  `;
  document.head.appendChild(style);

  mount.innerHTML = `
    <div class="bc-card">
      <div class="bc-header">
        <h2>💬 ${escapeHtml(subjectName)} · 学习心得交流区</h2>
        <span class="bc-count" id="bc-count">0 条交流</span>
      </div>
      <div class="bc-notice">
        📌 <strong>交流公约：</strong>欢迎分享复习笔记、记忆口诀与备考心得。本站已开启<strong>敏感词自动屏蔽</strong>，严禁辱骂、人身攻击、广告引流及任何不良信息；单次评论<strong>不超过 300 字</strong>。
      </div>
      <div class="bc-form-row">
        <input type="text" id="bc-nick" class="bc-input bc-nick" maxlength="16" placeholder="你的昵称（可选，默认：2414同学）">
      </div>
      <textarea id="bc-text" class="bc-textarea" maxlength="${MAX_LEN}" placeholder="写下你的${escapeHtml(subjectName)}学习心得、背诵技巧或易错提醒（限 300 字以内）…"></textarea>
      <div class="bc-toolbar">
        <span class="bc-char-counter" id="bc-counter">0 / ${MAX_LEN} 字</span>
        <button type="button" class="bc-submit" id="bc-submit">发表心得</button>
      </div>
      <div class="bc-msg" id="bc-msg" role="alert"></div>
      <div class="bc-list" id="bc-list"></div>
    </div>
  `;

  const nickEl = document.getElementById('bc-nick');
  const textEl = document.getElementById('bc-text');
  const counterEl = document.getElementById('bc-counter');
  const submitEl = document.getElementById('bc-submit');
  const msgEl = document.getElementById('bc-msg');
  const listEl = document.getElementById('bc-list');
  const countEl = document.getElementById('bc-count');

  // Restore saved nickname
  try {
    const savedNick = localStorage.getItem('beiyi2414_nickname');
    if (savedNick) nickEl.value = savedNick;
  } catch (_) {}

  let lastPostAt = 0;

  function showMsg(type, text) {
    msgEl.className = 'bc-msg ' + type;
    msgEl.textContent = text;
    if (type === 'ok') {
      clearTimeout(window.__bcTimer);
      window.__bcTimer = setTimeout(() => {
        msgEl.className = 'bc-msg';
      }, 2800);
    }
  }

  function updateCounter() {
    const len = textEl.value.length;
    counterEl.textContent = len + ' / ' + MAX_LEN + ' 字';
    counterEl.classList.toggle('over', len > MAX_LEN);
  }

  function render() {
    const list = loadComments();
    countEl.textContent = list.length + ' 条交流';
    if (!list.length) {
      listEl.innerHTML = '<div class="bc-empty">还没有同学留言，快来发表第一条学习心得吧～</div>';
      return;
    }
    listEl.innerHTML = list.map(item => `
      <div class="bc-item">
        <div class="bc-item-head">
          <div>
            <span class="bc-author">${escapeHtml(item.nick)}</span>
            <span class="bc-time"> · ${formatTime(item.ts)}</span>
          </div>
          <button type="button" class="bc-del" data-id="${escapeHtml(item.id)}" title="删除这条评论">删除</button>
        </div>
        <div class="bc-body">${escapeHtml(item.text)}</div>
      </div>
    `).join('');

    listEl.querySelectorAll('.bc-del').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const next = loadComments().filter(x => x.id !== id);
        saveComments(next);
        render();
      });
    });
  }

  textEl.addEventListener('input', updateCounter);

  submitEl.addEventListener('click', () => {
    const now = Date.now();
    if (now - lastPostAt < COOLDOWN_MS) {
      const wait = Math.ceil((COOLDOWN_MS - (now - lastPostAt)) / 1000);
      showMsg('err', '发言太快啦，请 ' + wait + ' 秒后再试。');
      return;
    }

    const nick = (nickEl.value.trim() || '2414同学').slice(0, 16);
    const nickCheck = checkContent(nick);
    if (!nickCheck.ok) {
      showMsg('err', '昵称' + nickCheck.msg);
      return;
    }

    const text = textEl.value;
    const res = checkContent(text);
    if (!res.ok) {
      showMsg('err', res.msg);
      return;
    }

    try { localStorage.setItem('beiyi2414_nickname', nick); } catch (_) {}

    const list = loadComments();
    list.unshift({
      id: 'c_' + now + '_' + Math.random().toString(36).slice(2, 7),
      nick: nick,
      text: text.trim(),
      ts: now
    });
    saveComments(list);
    lastPostAt = now;
    textEl.value = '';
    updateCounter();
    showMsg('ok', '✅ 心得发表成功！感谢分享。');
    render();
  });

  updateCounter();
  render();
})();
