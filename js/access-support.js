(() => {
  'use strict';
  const key = 'wedding-login-events-v1';
  let queue = [];
  let busy = false;
  const id = () => crypto.randomUUID();
  try { queue = JSON.parse(localStorage.getItem(key) || '[]'); } catch (_) {}
  if (!Array.isArray(queue)) queue = [];
  queue = queue.filter(event => event && Date.now() - Date.parse(event.occurredAt) < 7 * 86400000).slice(-50);
  function save() { try { localStorage.setItem(key, JSON.stringify(queue)); } catch (_) {} }
  function begin(inputId, automatic) {
    const event = { attemptId: id(), occurredAt: new Date().toISOString(), inputId: String(inputId || '').slice(0, 128), mode: automatic ? 'automatic' : 'manual', result: 'started', detail: '' };
    update(event, 'started');
    return event;
  }
  function update(event, result, detail = '') {
    Object.assign(event, { result, detail: String(detail).slice(0, 500) });
    queue = queue.filter(item => item.attemptId !== event.attemptId);
    queue.push({ ...event });
    queue = queue.slice(-50);
    save();
    void flush();
  }
  async function flush() {
    if (busy || !queue.length || navigator.onLine === false) return;
    busy = true;
    try {
      while (queue.length) {
        const event = queue[0];
        const result = await window.WeddingAccess.request('recordLogin', event);
        if (!result?.ok) break;
        queue = queue.filter(item => item.attemptId !== event.attemptId || item.result !== event.result || item.detail !== event.detail);
        save();
      }
    } catch (_) { /* 通信復旧時に再送。履歴の失敗でログインを妨げない。 */ }
    finally { busy = false; }
  }
  function errorText(error) {
    const detail = String(error?.message || '');
    if (detail === 'IDを半角英数字で正しく入力してください') return detail;
    if (detail === 'ゲスト情報が見つかりません') return 'IDを確認できませんでした\nゲスト情報が見つかりません';
    const text = 'IDを確認できませんでした\n「ログインできない場合はこちら」\nを押してください';
    return /GASと通信できませんでした|通信がタイムアウトしました/.test(detail)
      ? text + '\n新郎新婦にご連絡ください' : text;
  }
  function clearGuest() {
    for (const storage of ['localStorage', 'sessionStorage']) {
      try {
        const target = window[storage];
        for (let i = target.length - 1; i >= 0; i--) {
          const name = target.key(i);
          if (name?.startsWith('yusuke-aika-wedding-') || name?.startsWith('wedding-puzzle-viewed:')) target.removeItem(name);
        }
      } catch (_) {}
    }
  }
  window.WeddingLogin = { begin, update, flush, errorText, clearGuest, id };
  window.addEventListener('online', flush);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void flush(); });
  window.setInterval(flush, 60000);
  void flush();
})();
