(async () => {
  try {
    await magpie.ready;
    const base = new URL(magpie.service || 'http://127.0.0.1:3477/', location.href);
    if (!base.pathname.endsWith('/')) base.pathname += '/';
    location.replace(new URL('settings', base).href);
  } catch (error) {
    document.getElementById('result').textContent = `服务尚未就绪：${error.message}。请用 Spotlight 打开「Magpie 额度悬浮窗」。`;
  }
})();
