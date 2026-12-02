(async () => {
  try {
    await magpie.ready;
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
