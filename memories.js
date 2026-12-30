/* 北艺汉语言2414 · 云端班级留念墙组件（Supabase 实时同步）
 * 功能：
 * - 写下班级留念卡片（昵称 + 标签 + 配色主题 + 寄语，限 300 字）
 * - 内置严格敏感词与不良信息屏蔽
 * - 支持全班跨设备实时查看与安全点赞祝福（Supabase RPC like_memory）
 */
(function () {
  const mount = document.getElementById('beiyi-memories');
  if (!mount) return;

  const SUPABASE_URL = 'https://dxqdqbtmqeyrkmxaxggq.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_kDlhvrzGyNjVXE5kQLtC_A_g28QbvmE';
  const REST_URL = SUPABASE_URL + '/rest/v1/memories';
  const LIKE_RPC = SUPABASE_URL + '/rest/v1/rpc/like_memory';
  const LIKED_KEY = 'beiyi2414_liked_memories_v1';
  const MAX_LEN = 300;
  const COOLDOWN_MS = 10000;

  const TAGS = ['2414留念', '期末加油', '逢考必过', '致青春', '同学情谊', '学习打卡'];
  const THEMES = [
    { id: 'crimson', label: '绛红', accent: '#b91c1c', bg: 'rgba(185, 28, 28, 0.06)' },
    { id: 'indigo',  label: '青蓝', accent: '#1d4ed8', bg: 'rgba(29, 78, 216, 0.06)' },
    { id: 'amber',   label: '暖金', accent: '#b45309', bg: 'rgba(180, 83, 9, 0.07)' },
    { id: 'emerald', label: '翠竹', accent: '#047857', bg: 'rgba(4, 120, 87, 0.06)' }
  ];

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
    if (!trimmed) return { ok: false, msg: '请写下你的留念寄语后再贴上墙。' };
    if (trimmed.length > MAX_LEN) {
      return { ok: false, msg: '单条留念不能超过 ' + MAX_LEN + ' 个字（当前 ' + trimmed.length + ' 字）。' };
    }
    const norm = normalizeText(trimmed);
    for (let i = 0; i < BANNED_WORDS.length; i++) {
      const w = normalizeText(BANNED_WORDS[i]);
      if (w && norm.includes(w)) {
        return { ok: false, msg: '内容包含敏感词或不文明用语，已拦截。请文明留念，严禁辱骂和发布不良信息。' };
      }
    }
    for (let i = 0; i < SPAM_PATTERNS.length; i++) {
      if (SPAM_PATTERNS[i].test(trimmed)) {
        return { ok: false, msg: '留念墙禁止发布外部链接或引流联系方式。' };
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

  function formatDate(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function getLikedSet() {
    try { return new Set(JSON.parse(localStorage.getItem(LIKED_KEY) || '[]')); }
    catch (_) { return new Set(); }
  }
  function saveLikedSet(set) {
    try { localStorage.setItem(LIKED_KEY, JSON.stringify([...set])); } catch (_) {}
  }

  const style = document.createElement('style');
  style.textContent = `
    .mem-composer {
      background: var(--surface, #fff);
      border: 1px solid var(--border, #e5ddd2);
      border-radius: 18px;
      padding: 22px 24px;
      box-shadow: var(--shadow, 0 10px 30px rgba(0,0,0,0.06));
      margin-bottom: 20px;
    }
    .mem-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 14px;
    }
    .mem-badges { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .mem-pill {
      font-size: 12px;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: 999px;
      background: rgba(4, 120, 87, 0.12);
      color: #047857;
    }
    html[data-theme="dark"] .mem-pill {
      background: rgba(52, 211, 153, 0.16);
      color: #34d399;
    }
    .mem-refresh {
      border: 1px solid var(--border);
      background: var(--surface-soft);
      color: var(--text);
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .mem-refresh:hover { border-color: var(--primary); color: var(--primary); }
    .mem-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      margin-bottom: 12px;
    }
    .mem-input, .mem-textarea {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 9px 12px;
      font-size: 14px;
      font-family: inherit;
      background: var(--surface-soft);
      color: var(--text);
      outline: none;
    }
    .mem-input:focus, .mem-textarea:focus { border-color: var(--primary); }
    .mem-nick { width: 210px; }
    .mem-textarea { width: 100%; min-height: 86px; resize: vertical; margin-bottom: 10px; }
    .mem-tag-btn, .mem-theme-btn {
      border: 1px solid var(--border);
      background: var(--surface-soft);
      color: var(--text);
      font-size: 12.5px;
      font-weight: 600;
      padding: 5px 11px;
      border-radius: 999px;
      cursor: pointer;
    }
    .mem-tag-btn.active {
      background: var(--primary);
      color: #fff;
      border-color: var(--primary);
    }
    .mem-theme-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .mem-theme-btn.active {
      border-width: 2px;
      border-color: var(--primary);
    }
    .mem-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
    .mem-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }
    .mem-counter { font-size: 12.5px; color: var(--muted); }
    .mem-submit {
      border: none;
      background: var(--primary);
      color: #fff;
      font-size: 14px;
      font-weight: 700;
      padding: 9px 22px;
      border-radius: 10px;
      cursor: pointer;
    }
    .mem-submit:disabled { opacity: 0.55; cursor: not-allowed; }
    .mem-msg {
      margin-top: 10px;
      font-size: 13px;
      padding: 8px 12px;
      border-radius: 8px;
      display: none;
    }
    .mem-msg.err { display: block; background: rgba(220, 38, 38, 0.1); color: #dc2626; }
    .mem-msg.ok  { display: block; background: rgba(4, 120, 87, 0.1); color: #047857; }
    html[data-theme="dark"] .mem-msg.err { color: #fca5a5; }
    html[data-theme="dark"] .mem-msg.ok  { color: #6ee7b7; }
    .mem-wall {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
      gap: 16px;
    }
    .mem-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-top: 4px solid var(--mc-accent, #b91c1c);
      border-radius: 14px;
      padding: 18px;
      box-shadow: var(--shadow);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 12px;
    }
    .mem-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .mem-card-tag {
      font-size: 11.5px;
      font-weight: 700;
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--mc-bg, rgba(185,28,28,0.08));
      color: var(--mc-accent, #b91c1c);
    }
    .mem-card-time { font-size: 11.5px; color: var(--muted); }
    .mem-card-body {
      font-size: 14.5px;
      line-height: 1.65;
      white-space: pre-wrap;
      word-break: break-word;
      color: var(--text);
    }
    .mem-card-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 10px;
      border-top: 1px dashed var(--border);
      font-size: 13px;
    }
    .mem-card-nick { font-weight: 700; color: var(--text); }
    .mem-like-btn {
      border: 1px solid var(--border);
      background: var(--surface-soft);
      color: var(--text);
      border-radius: 999px;
      padding: 3px 11px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.12s ease, border-color 0.15s ease;
    }
    .mem-like-btn:hover { border-color: #ef4444; transform: scale(1.04); }
    .mem-like-btn.liked {
      background: rgba(239, 68, 68, 0.12);
      border-color: #ef4444;
      color: #dc2626;
    }
    .mem-empty {
      grid-column: 1 / -1;
      text-align: center;
      padding: 32px 16px;
      color: var(--muted);
      background: var(--surface);
      border: 1px dashed var(--border);
      border-radius: 14px;
      font-size: 14px;
    }
  `;
  document.head.appendChild(style);

  mount.innerHTML = `
    <div class="mem-composer">
      <div class="mem-top-bar">
        <div class="mem-badges">
          <span class="mem-pill">☁️ 全班云端实时留念</span>
          <span class="mem-pill" id="mem-total-count" style="background:var(--primary-soft);color:var(--primary);">加载中…</span>
        </div>
        <button type="button" class="mem-refresh" id="mem-refresh">🔄 刷新留念墙</button>
      </div>
      <div class="mem-row">
        <input type="text" id="mem-nick" class="mem-input mem-nick" maxlength="16" placeholder="署名 / 昵称（默认：2414同学）">
        <div id="mem-tags" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
      </div>
      <div class="mem-row" id="mem-themes">
        <span style="font-size:12.5px;color:var(--muted);font-weight:600;">卡片配色：</span>
      </div>
      <textarea id="mem-text" class="mem-textarea" maxlength="${MAX_LEN}" placeholder="写下属于北艺汉语言2414的复习纪念、愿望或给同学们的寄语吧（限 300 字以内，已开启敏感词过滤）…"></textarea>
      <div class="mem-foot">
        <span class="mem-counter" id="mem-counter">0 / ${MAX_LEN} 字 · 严禁辱骂与不良信息</span>
        <button type="button" class="mem-submit" id="mem-submit">✨ 贴上留念墙</button>
      </div>
      <div class="mem-msg" id="mem-msg" role="alert"></div>
    </div>
    <div class="mem-wall" id="mem-wall">
      <div class="mem-empty">正在加载云端留念卡片…</div>
    </div>
  `;

  let selectedTag = TAGS[0];
  let selectedTheme = THEMES[0].id;
  let lastPostAt = 0;

  const nickEl = document.getElementById('mem-nick');
  const textEl = document.getElementById('mem-text');
  const counterEl = document.getElementById('mem-counter');
  const submitEl = document.getElementById('mem-submit');
  const refreshEl = document.getElementById('mem-refresh');
  const msgEl = document.getElementById('mem-msg');
  const wallEl = document.getElementById('mem-wall');
  const totalEl = document.getElementById('mem-total-count');

  try {
    const savedNick = localStorage.getItem('beiyi2414_nickname');
    if (savedNick) nickEl.value = savedNick;
  } catch (_) {}

  // Render tags
  const tagsWrap = document.getElementById('mem-tags');
  TAGS.forEach(t => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mem-tag-btn' + (t === selectedTag ? ' active' : '');
    b.textContent = '#' + t;
    b.addEventListener('click', () => {
      selectedTag = t;
      tagsWrap.querySelectorAll('.mem-tag-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
    });
    tagsWrap.appendChild(b);
  });

  // Render themes
  const themesWrap = document.getElementById('mem-themes');
  THEMES.forEach(th => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mem-theme-btn' + (th.id === selectedTheme ? ' active' : '');
    b.innerHTML = `<span class="mem-dot" style="background:${th.accent};"></span>${th.label}`;
    b.addEventListener('click', () => {
      selectedTheme = th.id;
      themesWrap.querySelectorAll('.mem-theme-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
    });
    themesWrap.appendChild(b);
  });

  function showMsg(type, txt) {
    msgEl.className = 'mem-msg ' + type;
    msgEl.textContent = txt;
    if (type === 'ok') {
      clearTimeout(window.__memTimer);
      window.__memTimer = setTimeout(() => { msgEl.className = 'mem-msg'; }, 2800);
    }
  }

  function themeStyle(id) {
    return THEMES.find(t => t.id === id) || THEMES[0];
  }

  function renderWall(list) {
    totalEl.textContent = list.length + ' 张留念卡片';
    if (!list.length) {
      wallEl.innerHTML = '<div class="mem-empty">留念墙还是空的，快来贴上北艺汉语言2414的第一张留念卡片吧 ✨</div>';
      return;
    }
    const liked = getLikedSet();
    wallEl.innerHTML = list.map(m => {
      const th = themeStyle(m.theme);
      const isLiked = liked.has(m.id);
      return `
        <article class="mem-card" style="--mc-accent:${th.accent};--mc-bg:${th.bg};">
          <div>
            <div class="mem-card-head">
              <span class="mem-card-tag">#${escapeHtml(m.tag || '2414留念')}</span>
              <span class="mem-card-time">${formatDate(m.created_at)}</span>
            </div>
            <div class="mem-card-body" style="margin-top:10px;">${escapeHtml(m.content)}</div>
          </div>
          <div class="mem-card-foot">
            <span class="mem-card-nick">—— ${escapeHtml(m.nick)}</span>
            <button type="button" class="mem-like-btn${isLiked ? ' liked' : ''}" data-id="${escapeHtml(m.id)}">
              ${isLiked ? '❤️' : '🤍'} <span class="like-num">${m.likes || 0}</span>
            </button>
          </div>
        </article>
      `;
    }).join('');

    wallEl.querySelectorAll('.mem-like-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const set = getLikedSet();
        if (set.has(id)) return;
        set.add(id);
        saveLikedSet(set);
        btn.classList.add('liked');
        const numEl = btn.querySelector('.like-num');
        const cur = parseInt(numEl.textContent, 10) || 0;
        btn.innerHTML = '❤️ <span class="like-num">' + (cur + 1) + '</span>';
        try {
          const resp = await fetch(LIKE_RPC, {
            method: 'POST',
            headers: { 'apikey': SUPABASE_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ memory_id: id })
          });
          if (resp.ok) {
            const newVal = await resp.json();
            if (typeof newVal === 'number') {
              btn.innerHTML = '❤️ <span class="like-num">' + newVal + '</span>';
            }
          }
        } catch (_) {}
      });
    });
  }

  async function fetchMemories() {
    try {
      const resp = await fetch(REST_URL + '?select=id,nick,tag,theme,content,likes,created_at&order=created_at.desc&limit=80', {
        headers: { 'apikey': SUPABASE_KEY, 'Accept': 'application/json' }
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      renderWall(Array.isArray(data) ? data : []);
    } catch (_) {
      totalEl.textContent = '连接失败';
      wallEl.innerHTML = '<div class="mem-empty">留念墙加载失败，请点击「刷新留念墙」重试。</div>';
    }
  }

  textEl.addEventListener('input', () => {
    counterEl.textContent = textEl.value.length + ' / ' + MAX_LEN + ' 字 · 严禁辱骂与不良信息';
  });
  refreshEl.addEventListener('click', fetchMemories);

  submitEl.addEventListener('click', async () => {
    const now = Date.now();
    if (now - lastPostAt < COOLDOWN_MS) {
      const wait = Math.ceil((COOLDOWN_MS - (now - lastPostAt)) / 1000);
      showMsg('err', '贴卡片太快啦，请 ' + wait + ' 秒后再试。');
      return;
    }
    const nick = (nickEl.value.trim() || '2414同学').slice(0, 16);
    const nickCheck = checkContent(nick);
    if (!nickCheck.ok) { showMsg('err', '署名' + nickCheck.msg); return; }

    const res = checkContent(textEl.value);
    if (!res.ok) { showMsg('err', res.msg); return; }

    try { localStorage.setItem('beiyi2414_nickname', nick); } catch (_) {}

    submitEl.disabled = true;
    submitEl.textContent = '正在贴上墙…';
    try {
      const resp = await fetch(REST_URL, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_KEY,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify({
          nick: nick,
          tag: selectedTag,
          theme: selectedTheme,
          content: textEl.value.trim()
        })
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      lastPostAt = Date.now();
      textEl.value = '';
      counterEl.textContent = '0 / ' + MAX_LEN + ' 字 · 严禁辱骂与不良信息';
      showMsg('ok', '✨ 留念卡片已贴上云端留念墙，全班同学都能看到！');
      await fetchMemories();
    } catch (_) {
      showMsg('err', '发送失败，请检查网络后重试。');
    } finally {
      submitEl.disabled = false;
      submitEl.textContent = '✨ 贴上留念墙';
    }
  });

  fetchMemories();
})();
