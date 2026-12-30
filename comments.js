/* 北艺汉语言2414 · 科目学习心得评论区组件（Supabase 云端实时同步版）
 * 特性：
 * - 接入 Supabase 免费云端数据库，全班跨设备实时互通
 * - 按科目独立分区（guhan / xiandai / mayuan），绝不影响任何原有题库与学习内容
 * - 严格限制单次评论不超过 300 字（前端实时计数 + 数据库约束双重校验）
 * - 内置敏感词、辱骂及不良信息过滤（含去空格/符号/全角归一化防绕过）
 * - 防刷屏冷却保护，自动适配浅色/深色主题
 */
(function () {
  const mount = document.getElementById('beiyi-comments');
  if (!mount) return;

  const SUPABASE_URL = 'https://dxqdqbtmqeyrkmxaxggq.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_kDlhvrzGyNjVXE5kQLtC_A_g28QbvmE';
  const REST_URL = SUPABASE_URL + '/rest/v1/comments';

  const subjectId = mount.getAttribute('data-subject') || 'guhan';
  const subjectName = mount.getAttribute('data-subject-name') || '本科目';
  const MAX_LEN = 300;
  const COOLDOWN_MS = 10000;

  // 敏感词与不良信息拦截词库
  const BANNED_WORDS = [
    '傻逼', '煞笔', '沙比', '傻b', 'sb', 'nmsl', 'cnm', 'tmd', 'nmb', 'wdnmd', 'rnm',
    '妈的', '他妈的', '她妈的', '操你', '草你', '肏你', '日你', '滚蛋', '去死', '死全家',
    '废物', '垃圾人', '智障', '脑残', '弱智', '白痴', '蠢货', '混蛋', '王八蛋', '畜生',
    '狗东西', '贱人', '婊子', '荡妇', '杂种', '孽障', '傻缺', '二百五', '神经病',
    'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'slut', 'whore', 'dick', 'pussy',
    '色情', '淫秽', '约炮', '一夜情', '裸聊', '嫖娼', '卖淫', '黄片', 'av女优', '成人网',
    '做爱', '性交', '强奸', '迷药', '春药', '情色', 'porn', 'xxx',
    '赌博', '网赌', '博彩', '六合彩', '时时彩', '代考', '枪手', '作弊器', '办证', '假证',
    '冰毒', '海洛因', '大麻', '摇头丸', '吸毒', '贩毒', '传销', '洗钱', '刷单兼职',
    '自杀教程', '炸弹制作', '枪支买卖', '恐怖袭击', '法轮功', '反动', '台独', '港独', '藏独', '疆独'
  ];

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

  function formatTime(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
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
    .bc-header-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .bc-pill {
      font-size: 12px;
      padding: 3px 10px;
      border-radius: 999px;
      font-weight: 700;
    }
    .bc-cloud {
      background: rgba(4, 120, 87, 0.12);
      color: #047857;
    }
    .bc-count {
      background: rgba(185, 28, 28, 0.1);
      color: #b91c1c;
    }
    body.dark .bc-cloud, html[data-theme="dark"] .bc-cloud {
      background: rgba(52, 211, 153, 0.16);
      color: #34d399;
    }
    body.dark .bc-count, html[data-theme="dark"] .bc-count {
      background: rgba(248, 113, 113, 0.16);
      color: #f87171;
    }
    .bc-refresh {
      border: 1px solid var(--border, #d8d1c7);
      background: transparent;
      color: inherit;
      font-size: 12px;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 999px;
      cursor: pointer;
    }
    .bc-refresh:hover { border-color: #b91c1c; color: #b91c1c; }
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
    .bc-input:focus, .bc-textarea:focus { border-color: #b91c1c; }
    .bc-nick { max-width: 240px; flex: 1; min-width: 160px; }
    .bc-textarea { min-height: 92px; resize: vertical; margin-bottom: 10px; }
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
    .bc-char-counter.over { color: #dc2626; font-weight: 700; }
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
    .bc-submit:disabled { opacity: 0.55; cursor: not-allowed; }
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
    .bc-list { margin-top: 18px; display: grid; gap: 12px; }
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
    .bc-author { font-weight: 700; color: #b91c1c; }
    body.dark .bc-author, html[data-theme="dark"] .bc-author { color: #f87171; }
    .bc-time { font-size: 12px; color: var(--muted, #64748b); }
    .bc-body {
      font-size: 14px;
      line-height: 1.65;
      white-space: pre-wrap;
      word-break: break-word;
    }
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
        <div class="bc-header-right">
          <span class="bc-pill bc-cloud">☁️ 云端实时同步</span>
          <span class="bc-pill bc-count" id="bc-count">加载中…</span>
          <button type="button" class="bc-refresh" id="bc-refresh">🔄 刷新</button>
        </div>
      </div>
      <div class="bc-notice">
        📌 <strong>交流公约：</strong>全班云端共享，欢迎交流复习笔记与记忆口诀。已开启<strong>敏感词自动屏蔽</strong>，严禁辱骂、人身攻击、广告引流及不良信息；单次评论<strong>不超过 300 字</strong>。
      </div>
      <div class="bc-form-row">
        <input type="text" id="bc-nick" class="bc-input bc-nick" maxlength="16" placeholder="你的昵称（可选，默认：2414同学）">
      </div>
      <textarea id="bc-text" class="bc-textarea" maxlength="${MAX_LEN}" placeholder="写下你的${escapeHtml(subjectName)}学习心得、背诵技巧或易错提醒（限 300 字以内）…"></textarea>
      <div class="bc-toolbar">
        <span class="bc-char-counter" id="bc-counter">0 / ${MAX_LEN} 字</span>
        <button type="button" class="bc-submit" id="bc-submit">发表到云端</button>
      </div>
      <div class="bc-msg" id="bc-msg" role="alert"></div>
      <div class="bc-list" id="bc-list"><div class="bc-empty">正在连接云端加载心得…</div></div>
    </div>
  `;

  const nickEl = document.getElementById('bc-nick');
  const textEl = document.getElementById('bc-text');
  const counterEl = document.getElementById('bc-counter');
  const submitEl = document.getElementById('bc-submit');
  const refreshEl = document.getElementById('bc-refresh');
  const msgEl = document.getElementById('bc-msg');
  const listEl = document.getElementById('bc-list');
  const countEl = document.getElementById('bc-count');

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
      window.__bcTimer = setTimeout(() => { msgEl.className = 'bc-msg'; }, 2800);
    }
  }

  function updateCounter() {
    const len = textEl.value.length;
    counterEl.textContent = len + ' / ' + MAX_LEN + ' 字';
    counterEl.classList.toggle('over', len > MAX_LEN);
  }

  function renderList(list) {
    countEl.textContent = list.length + ' 条交流';
    if (!list.length) {
      listEl.innerHTML = '<div class="bc-empty">还没有同学留言，快来发表第一条云端学习心得吧～</div>';
      return;
    }
    listEl.innerHTML = list.map(item => `
      <div class="bc-item">
        <div class="bc-item-head">
          <span class="bc-author">${escapeHtml(item.nick)}</span>
          <span class="bc-time">${formatTime(item.created_at)}</span>
        </div>
        <div class="bc-body">${escapeHtml(item.content)}</div>
      </div>
    `).join('');
  }

  async function fetchComments() {
    try {
      const url = REST_URL + '?subject=eq.' + encodeURIComponent(subjectId) + '&select=id,nick,content,created_at&order=created_at.desc&limit=100';
      const resp = await fetch(url, {
        headers: { 'apikey': SUPABASE_KEY, 'Accept': 'application/json' }
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      renderList(Array.isArray(data) ? data : []);
    } catch (err) {
      countEl.textContent = '连接失败';
      listEl.innerHTML = '<div class="bc-empty">云端加载失败，请稍后点击右上角「刷新」重试。</div>';
    }
  }

  textEl.addEventListener('input', updateCounter);
  refreshEl.addEventListener('click', fetchComments);

  submitEl.addEventListener('click', async () => {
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

    submitEl.disabled = true;
    submitEl.textContent = '正在发表…';
    try {
      const resp = await fetch(REST_URL, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_KEY,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify({
          subject: subjectId,
          nick: nick,
          content: text.trim()
        })
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      lastPostAt = Date.now();
      textEl.value = '';
      updateCounter();
      showMsg('ok', '✅ 心得已同步至云端，全班同学均可看到！');
      await fetchComments();
    } catch (err) {
      showMsg('err', '发表失败，请检查网络后重试。');
    } finally {
      submitEl.disabled = false;
      submitEl.textContent = '发表到云端';
    }
  });

  updateCounter();
  fetchComments();
})();
