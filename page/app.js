(async () => {
  try {
    const ready = await magpie.ready;
    const lang = ready?.theme?.lang;
    const copy = {
      en: ['Quota plugin settings', 'Connecting to the settings page…', 'Open the window, choose its layout and accounts, and manage the Claude Code status line.'],
      'zh-TW': ['額度外掛設定', '正在連線設定頁面…', '在這裡管理懸浮窗開關、樣式、帳號順序，以及 Claude Code 狀態列的附加、覆蓋與還原。'],
      ja: ['クォータプラグイン設定', '設定ページに接続しています…', 'ウィンドウの表示、レイアウト、アカウント順、Claude Code ステータスバーを管理します。'],
      de: ['Kontingent-Plugin-Einstellungen', 'Verbindung zur Einstellungsseite…', 'Fenster, Layout, Konten und die Claude-Code-Statusleiste verwalten.'],
    }[lang];
    if (copy) {
      document.title = copy[0];
      document.querySelector('h1').textContent = copy[0];
      document.querySelector('main > p').textContent = copy[1];
      document.querySelector('.hint').textContent = copy[2];
    }
    // In magpie web the bridge gives the service through magpie; in the desktop
    // window it is loopback, on the port this plugin's own option names.
    let port = 3483;
    try { port = Number((await magpie.options.get())?.port) || port; } catch { /* first run */ }
    const base = new URL(magpie.service || `http://127.0.0.1:${port}/`, location.href);
    if (!base.pathname.endsWith('/')) base.pathname += '/';
    // The host warms the service beside the page; give the port a moment to
    // listen before the frame moves there.
    await new Promise(r => setTimeout(r, 300));
    location.replace(new URL('settings', base).href);
  } catch (error) {
    document.getElementById('result').textContent = `服务尚未就绪：${error.message}。请稍后重试，或用 Spotlight 打开「Magpie 额度悬浮窗」。`;
  }
})();
