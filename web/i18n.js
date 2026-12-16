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
    '已切换桌宠形象。': { en: 'Desk pet changed.', 'zh-TW': '已切換桌寵形象。', ja: 'デスクトップペットを変更しました。', de: 'Schreibtisch-Pet gewechselt.' },
    '桌宠已隐藏。': { en: 'Desk pet hidden.', 'zh-TW': '桌寵已隱藏。', ja: 'デスクトップペットを非表示にしました。', de: 'Schreibtisch-Pet ausgeblendet.' },
    '桌宠已打开。': { en: 'Desk pet shown.', 'zh-TW': '桌寵已開啟。', ja: 'デスクトップペットを表示しました。', de: 'Schreibtisch-Pet angezeigt.' },
    '已更新桌宠设置。': { en: 'Desk pet settings updated.', 'zh-TW': '已更新桌寵設定。', ja: 'デスクトップペットの設定を更新しました。', de: 'Schreibtisch-Pet-Einstellungen aktualisiert.' },
    '桌宠会用动作片段跟着悬浮窗跳跃、探头、藏到窗后。': { en: 'The pet uses animation clips to hop, peek out, and hide behind the floating window.', 'zh-TW': '桌寵會用動作片段跟著懸浮窗跳躍、探頭、藏到窗後。', ja: 'デスクトップペットはアニメーションクリップでウィンドウに合わせて跳ねたり、覗いたり、後ろに隠れたりします。', de: 'Das Pet springt, lugt hervor und versteckt sich mit Animationsclips am schwebenden Fenster.' },
    '蓝发鲸鱼娘': { en: 'Blue-haired whale girl', 'zh-TW': '藍髮鯨魚娘', ja: '青髪のクジラ娘', de: 'Blauhaariges Wal-Mädchen' },
    '猫和老鼠': { en: 'Tom & Jerry', 'zh-TW': '貓和老鼠', ja: 'トムとジェリー', de: 'Tom und Jerry' },
    '乐一通': { en: 'Looney Tunes', 'zh-TW': '樂一通', ja: 'ルーニー・テューンズ', de: 'Looney Tunes' },
    '垂耳狗': { en: 'Droopy dog', 'zh-TW': '垂耳狗', ja: '垂れ耳の犬', de: 'Hängeohriger Hund' },
    '单片眼镜': { en: 'Monocle', 'zh-TW': '單片眼鏡', ja: 'モノクル', de: 'Monokel' },
    '兔八哥': { en: 'Bugs Bunny', 'zh-TW': '兔八哥', ja: 'バッグス・バニー', de: 'Bugs Bunny' },
    '德鲁比': { en: 'Droopy', 'zh-TW': '德魯比', ja: 'ドルーピー', de: 'Droopy' },
    '雷金纳德狐': { en: 'Reginald Fox', 'zh-TW': '雷金納德狐', ja: 'レジナルド・フォックス', de: 'Reginald Fuchs' },
    '大表哥': { en: 'Muscles Mouse', 'zh-TW': '大表哥', ja: 'マッスル・マウス', de: 'Muscles Mouse' },
    '大肥鱼': { en: 'Chubby Fish', 'zh-TW': '大肥魚', ja: 'ぷくぷく魚', de: 'Dicker Fisch' },
    '桌宠大小': { en: 'Desk pet size', 'zh-TW': '桌寵大小', ja: 'デスクトップペットの大きさ', de: 'Größe des Schreibtisch-Pets' },
    '活跃度': { en: 'Activity', 'zh-TW': '活躍度', ja: '活発さ', de: 'Aktivität' },
    '允许离开悬浮窗范围': { en: 'Let the pet roam outside the window', 'zh-TW': '允許離開懸浮窗範圍', ja: 'ウィンドウの外へ自由に動けるようにする', de: 'Pet darf sich außerhalb des Fensters bewegen' },
    '小': { en: 'Small', 'zh-TW': '小', ja: '小', de: 'Klein' },
    '中': { en: 'Medium', 'zh-TW': '中', ja: '中', de: 'Mittel' },
    '大': { en: 'Large', 'zh-TW': '大', ja: '大', de: 'Groß' },
    '安静': { en: 'Quiet', 'zh-TW': '安靜', ja: 'おとなしい', de: 'Ruhig' },
    '正常': { en: 'Normal', 'zh-TW': '正常', ja: '普通', de: 'Normal' },
    '活泼': { en: 'Playful', 'zh-TW': '活潑', ja: '活発', de: 'Verspielt' },
    '显示桌宠': { en: 'Show desk pet', 'zh-TW': '顯示桌寵', ja: 'デスクトップペットを表示', de: 'Schreibtisch-Pet anzeigen' },
    '桌宠': { en: 'Desk pet', 'zh-TW': '桌寵', ja: 'デスクトップペット', de: 'Schreibtisch-Pet' },
    '追加额度': { en: 'Quota appended', 'zh-TW': '已追加額度', ja: 'クォータ追加', de: 'Kontingent angehängt' },
    '独立状态栏': { en: 'Standalone status line', 'zh-TW': '獨立狀態列', ja: '単独ステータスバー', de: 'Eigene Statusleiste' },
    '替换额度': { en: 'Quota replaced', 'zh-TW': '已替換額度', ja: 'クォータ置換', de: 'Kontingent ersetzt' },
    '账号 HUD': { en: 'Account HUD', 'zh-TW': '帳號 HUD', ja: 'アカウント HUD', de: 'Konto-HUD' },
    '未应用': { en: 'Not applied', 'zh-TW': '尚未套用', ja: '未適用', de: 'Nicht angewendet' },
    '复制失败，请手动选择。': { en: 'Copy failed; select the text manually.', 'zh-TW': '複製失敗，請手動選取。', ja: 'コピーに失敗しました。手動で選択してください。', de: 'Kopieren fehlgeschlagen; bitte manuell markieren.' },
    '已复制诊断信息。': { en: 'Diagnostics copied.', 'zh-TW': '已複製診斷資訊。', ja: '診断情報をコピーしました。', de: 'Diagnose kopiert.' },
    '复制诊断信息': { en: 'Copy diagnostics', 'zh-TW': '複製診斷資訊', ja: '診断情報をコピー', de: 'Diagnose kopieren' },
    '状态栏模式': { en: 'Status line mode', 'zh-TW': '狀態列模式', ja: 'ステータスバーのモード', de: 'Statusleistenmodus' },
    '界面语言': { en: 'Language', 'zh-TW': '介面語言', ja: '表示言語', de: 'Sprache' },
    '系统': { en: 'System', 'zh-TW': '系統', ja: 'システム', de: 'System' },
    '运行环境': { en: 'Runtime', 'zh-TW': '執行環境', ja: 'ランタイム', de: 'Laufzeit' },
    '状态目录': { en: 'State directory', 'zh-TW': '狀態目錄', ja: '状態ディレクトリ', de: 'Statusverzeichnis' },
    '安装位置': { en: 'Install location', 'zh-TW': '安裝位置', ja: 'インストール先', de: 'Installationsort' },
    'Magpie 网关': { en: 'Magpie gateway', 'zh-TW': 'Magpie 閘道', ja: 'Magpie ゲートウェイ', de: 'Magpie-Gateway' },
    '服务': { en: 'Service', 'zh-TW': '服務', ja: 'サービス', de: 'Dienst' },
    '插件版本': { en: 'Plugin version', 'zh-TW': '外掛版本', ja: 'プラグインのバージョン', de: 'Plugin-Version' },
    '关于本机': { en: 'About this machine', 'zh-TW': '關於本機', ja: 'この環境について', de: 'Über diese Installation' },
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
    '读取间隔': { en: 'Reading interval', 'zh-TW': '讀取間隔', ja: '読み取り間隔', de: 'Leseintervall' },
    '自动刷新': { en: 'Auto-refresh', 'zh-TW': '自動更新', ja: '自動更新', de: 'Automatisch aktualisieren' },
    '读数比这个时间旧时，向 Magpie 请求刷新服务商数据（额度与用量）。自动刷新最多每分钟一次。': {
      en: 'When a reading is older than this, ask Magpie to refresh the vendor’s quotas and usage. At most once a minute.',
      'zh-TW': '讀數比這個時間舊時，向 Magpie 請求重新整理服務商資料（額度與用量）。自動更新最多每分鐘一次。',
      ja: '読み取りがこの時間より古い場合、Magpie にサービス提供元のクォータと使用量の更新を依頼します。自動更新は最大 1 分に 1 回です。',
      de: 'Ist ein Messwert älter, bittet das Plugin Magpie, Kontingente und Nutzung des Anbieters zu aktualisieren. Höchstens einmal pro Minute.',
    },
    '正在刷新数据': { en: 'Refreshing data', 'zh-TW': '正在重新整理資料', ja: 'データを更新中', de: 'Daten werden aktualisiert' },
    '刷新数据': { en: 'Refresh data', 'zh-TW': '重新整理資料', ja: 'データを更新', de: 'Daten aktualisieren' },
    '在 GitHub 上给项目点 Star': { en: 'Star this project on GitHub', 'zh-TW': '在 GitHub 上給專案點 Star', ja: 'GitHub でプロジェクトに Star を付ける', de: 'Dieses Projekt auf GitHub mit einem Star versehen' },
    '已通过 gh 点 Star，谢谢！': { en: 'Starred with gh — thank you!', 'zh-TW': '已透過 gh 點 Star，謝謝！', ja: 'gh で Star を付けました。ありがとうございます！', de: 'Mit gh gestarnt — danke!' },
    '已打开 GitHub 页面，请点 Star。': { en: 'GitHub is open — please tap Star.', 'zh-TW': '已開啟 GitHub 頁面，請點 Star。', ja: 'GitHub を開きました。Star を押してください。', de: 'GitHub ist geöffnet — bitte Star antippen.' },
    'Star 失败：': { en: 'Could not star: ', 'zh-TW': 'Star 失敗：', ja: 'Star に失敗しました: ', de: 'Star fehlgeschlagen: ' },
    '在桌面查看额度；悬浮窗里右键可打开 Magpie、刷新数据或退出。': {
      en: 'See your quotas on the desktop; right-click the window to open Magpie, refresh data, or quit.',
      'zh-TW': '在桌面上查看額度；右鍵單擊視窗可開啟 Magpie、重新整理資料或退出。',
      ja: 'デスクトップでクォータを確認。ウィンドウを右クリックすると Magpie を開く、データを更新、終了が選べます。',
      de: 'Kontingente auf dem Desktop sehen; Rechtsklick öffnet Magpie, aktualisiert Daten oder beendet.',
    },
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
