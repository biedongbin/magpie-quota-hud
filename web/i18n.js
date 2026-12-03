/* The plugin's interface in Magpie's language. The service inlines
   window.QHUD_LANG from Magpie's settings ("system" follows the Mac) and
   locales.js holds the strings; this walks the page and translates whatever
   the renderers write, so new nodes are covered too. A missing string stays
   as written rather than blanking a label. */
(() => {
  const L = window.QHUD_LOCALES || {};
  const supported = ['en', 'zh-TW', 'ja', 'de'];
  let lang = String(window.QHUD_LANG || '');
  if (!supported.includes(lang)) lang = 'zh';
  window.QHUD_LANG = lang;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  if (lang === 'zh') return;

  const map = L[lang] || L.en || {};
  const EXTRA = {
    'Claude Code 状态栏': { en: 'Claude Code status line', 'zh-TW': 'Claude Code 狀態列', ja: 'Claude Code ステータスバー', de: 'Claude-Code-Statusleiste' },
    '显示今日 Token 用量': {
      en: 'Show today’s token usage',
      'zh-TW': '顯示今日 Token 用量',
      ja: '今日のトークン使用量を表示',
      de: 'Heutige Token-Nutzung anzeigen',
    },
    '已显示今日 Token 用量。': { en: 'Today’s token usage shown.', 'zh-TW': '已顯示今日 Token 用量。', ja: '今日のトークン使用量を表示します。', de: 'Heutige Token-Nutzung wird angezeigt.' },
    '已隐藏今日 Token 用量。': { en: 'Today’s token usage hidden.', 'zh-TW': '已隱藏今日 Token 用量。', ja: '今日のトークン使用量を非表示にしました。', de: 'Heutige Token-Nutzung wird ausgeblendet.' },
    '今日 Token': { en: 'Today’s tokens', 'zh-TW': '今日 Token', ja: '今日のトークン', de: 'Heutige Tokens' },
    '今日用量': { en: 'Today', 'zh-TW': '今日用量', ja: '今日', de: 'Heute' },
    '勾选要在 Claude Code 底部显示的账号，用 ↑ ↓ 调整顺序。': {
      en: 'Tick the accounts to show in Claude Code’s status line, and use ↑ ↓ to order them.',
      'zh-TW': '勾選要在 Claude Code 底部顯示的帳號，用 ↑ ↓ 調整順序。',
      ja: 'Claude Code のステータスバーに表示するアカウントを選び、↑ ↓ で並べ替えます。',
      de: 'Konten für die Claude-Code-Statusleiste auswählen und mit ↑ ↓ sortieren.',
    },
  };

  const DYNAMIC = {
    en: [
      [/^(\d+) 秒$/, m => `${m[1]} s`],
      [/^(\d+) 分钟$/, m => `${m[1]} min`],
      [/^(\d+) 分钟前读取$/, m => `Read ${m[1]} min ago`],
      [/^(\d+) 小时前读取$/, m => `Read ${m[1]} h ago`],
      [/^(\d+) 天前读取$/, m => `Read ${m[1]} d ago`],
      [/^(\d+) 分钟后重置$/, m => `Resets in ${m[1]} min`],
      [/^(\d+) 小时 (\d+) 分钟后重置$/, m => `Resets in ${m[1]} h ${m[2]} min`],
      [/^(\d+) 天 (\d+) 小时后重置$/, m => `Resets in ${m[1]} d ${m[2]} h`],
      [/^(\d+) 个账号$/, m => `${m[1]} account${m[1] === '1' ? '' : 's'}`],
      [/^(\d+) 个启用账号$/, m => `${m[1]} enabled account${m[1] === '1' ? '' : 's'}`],
      [/^已替换额度，显示 (.+)$/, m => `Replaced the quota section, showing ${m[1]}`],
      [/^已创建状态栏，显示 (.+)$/, m => `Status line created, showing ${m[1]}`],
      [/^已替换原额度部分，显示 (.+)$/, m => `Quota section replaced, showing ${m[1]}`],
      [/^已追加 (.+)$/, m => `Appended ${m[1]}`],
    ],
    'zh-TW': [
      [/^(\d+) 秒$/, m => `${m[1]} 秒`],
      [/^(\d+) 分钟$/, m => `${m[1]} 分鐘`],
      [/^(\d+) 分钟前读取$/, m => `${m[1]} 分鐘前讀取`],
      [/^(\d+) 小时前读取$/, m => `${m[1]} 小時前讀取`],
      [/^(\d+) 天前读取$/, m => `${m[1]} 天前讀取`],
      [/^(\d+) 分钟后重置$/, m => `將於 ${m[1]} 分鐘後重置`],
      [/^(\d+) 小时 (\d+) 分钟后重置$/, m => `將於 ${m[1]} 小時 ${m[2]} 分鐘後重置`],
      [/^(\d+) 天 (\d+) 小时后重置$/, m => `將於 ${m[1]} 天 ${m[2]} 小時後重置`],
      [/^(\d+) 个账号$/, m => `${m[1]} 個帳號`],
      [/^(\d+) 个启用账号$/, m => `${m[1]} 個啟用帳號`],
      [/^已替换额度，显示 (.+)$/, m => `已替換額度，顯示 ${m[1]}`],
      [/^已创建状态栏，显示 (.+)$/, m => `已建立狀態列，顯示 ${m[1]}`],
      [/^已替换原额度部分，显示 (.+)$/, m => `已替換原額度部分，顯示 ${m[1]}`],
      [/^已追加 (.+)$/, m => `已追加 ${m[1]}`],
    ],
    ja: [
      [/^(\d+) 秒$/, m => `${m[1]} 秒`],
      [/^(\d+) 分钟$/, m => `${m[1]} 分`],
      [/^(\d+) 分钟前读取$/, m => `${m[1]}分前に読み取り`],
      [/^(\d+) 小时前读取$/, m => `${m[1]}時間前に読み取り`],
      [/^(\d+) 天前读取$/, m => `${m[1]}日前に読み取り`],
      [/^(\d+) 分钟后重置$/, m => `あと${m[1]}分でリセット`],
      [/^(\d+) 小时 (\d+) 分钟后重置$/, m => `あと${m[1]}時間${m[2]}分でリセット`],
      [/^(\d+) 天 (\d+) 小时后重置$/, m => `あと${m[1]}日${m[2]}時間でリセット`],
      [/^(\d+) 个账号$/, m => `${m[1]}アカウント`],
      [/^(\d+) 个启用账号$/, m => `${m[1]}個の有効なアカウント`],
      [/^已替换额度，显示 (.+)$/, m => `クォータを置き換え、表示: ${m[1]}`],
      [/^已创建状态栏，显示 (.+)$/, m => `ステータスバーを作成、表示: ${m[1]}`],
      [/^已替换原额度部分，显示 (.+)$/, m => `クォータ部分を置き換え、表示: ${m[1]}`],
      [/^已追加 (.+)$/, m => `${m[1]} を追加`],
    ],
    de: [
      [/^(\d+) 秒$/, m => `${m[1]} Sek.`],
      [/^(\d+) 分钟$/, m => `${m[1]} Min.`],
      [/^(\d+) 分钟前读取$/, m => `Vor ${m[1]} Min. gelesen`],
      [/^(\d+) 小时前读取$/, m => `Vor ${m[1]} Std. gelesen`],
      [/^(\d+) 天前读取$/, m => `Vor ${m[1]} T. gelesen`],
      [/^(\d+) 分钟后重置$/, m => `Zurücksetzen in ${m[1]} Min.`],
      [/^(\d+) 小时 (\d+) 分钟后重置$/, m => `Zurücksetzen in ${m[1]} Std. ${m[2]} Min.`],
      [/^(\d+) 天 (\d+) 小时后重置$/, m => `Zurücksetzen in ${m[1]} T. ${m[2]} Std.`],
      [/^(\d+) 个账号$/, m => `${m[1]} Konten`],
      [/^(\d+) 个启用账号$/, m => `${m[1]} aktive Konten`],
      [/^已替换额度，显示 (.+)$/, m => `Kontingent ersetzt, angezeigt: ${m[1]}`],
      [/^已创建状态栏，显示 (.+)$/, m => `Statusleiste erstellt, angezeigt: ${m[1]}`],
      [/^已替换原额度部分，显示 (.+)$/, m => `Kontingentteil ersetzt, angezeigt: ${m[1]}`],
      [/^已追加 (.+)$/, m => `${m[1]} angehängt`],
    ],
  };
  const patterns = DYNAMIC[lang] || DYNAMIC.en;

  function core(text) {
    if (Object.hasOwn(EXTRA, text)) return EXTRA[text][lang] || EXTRA[text].en;
    if (Object.hasOwn(map, text)) return map[text];
    for (const [re, make] of patterns) {
      const m = re.exec(text);
      if (m) return make(m);
    }
    if (text.includes(' · ')) return text.split(' · ').map(core).join(' · ');
    return text;
  }
  function translate(text) {
    if (!/[\u4e00-\u9fff]/.test(text)) return text;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
    const out = core(m[2]);
    return out === m[2] ? text : m[1] + out + m[3];
  }
  window.qhudTranslate = translate;

  const ATTRS = ['title', 'aria-label', 'placeholder'];
  function attrs(el) {
    for (const name of ATTRS) {
      const value = el.getAttribute?.(name);
      if (value && /[\u4e00-\u9fff]/.test(value)) {
        const next = translate(value);
        if (next !== value) el.setAttribute(name, next);
      }
    }
  }
  function tree(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      if (root.__qhudTranslated) return;
      root.__qhudTranslated = true;
      if (root.nodeValue && /[\u4e00-\u9fff]/.test(root.nodeValue)) root.nodeValue = translate(root.nodeValue);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
    if (root.nodeType === Node.ELEMENT_NODE) {
      if (root.tagName === 'SCRIPT' || root.tagName === 'STYLE') return;
      attrs(root);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.__qhudTranslated) continue;
      node.__qhudTranslated = true;
      if (node.nodeValue && /[\u4e00-\u9fff]/.test(node.nodeValue)) node.nodeValue = translate(node.nodeValue);
    }
    for (const el of root.querySelectorAll?.('*') || []) attrs(el);
  }

  document.title = translate(document.title);
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') tree(record.target);
      else for (const node of record.addedNodes) tree(node);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => tree(document));
  else tree(document);
})();
