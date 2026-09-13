import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = (await readFile(new URL('../src/lib/push.js', import.meta.url), 'utf8'))
 .replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
function fixture({ ready = true, failSave = false, owner = null } = {}) {
 const writable = value => ({ value, set(next) { this.value = next; } });
 const token = writable({ id: 7, token: 'test-only' });
 const authReady = writable(ready);
 let unsubscribed = 0;
 let calls = 0;
 const subscription = { toJSON: () => ({ endpoint: 'test' }), unsubscribe: async () => { unsubscribed++; return true; } };
 const registration = { pushManager: { getSubscription: async () => subscription, subscribe: async () => subscription } };
 const storage = new Map(owner ? [['web_push_owner', owner]] : []);
 const api = new Function('browser', 'writable', 'get', 'userToken', 'siteSession', 'authReady', 'navigator', 'window', 'localStorage', 'fetch', source + '\nreturn {refreshPush, syncPushAccount, enablePush, pushState};')(
  true, writable, x => x.value, token, writable(null), authReady,
  { serviceWorker: { ready: Promise.resolve(registration), getRegistration: async () => registration } },
  { PushManager: function () {} },
  { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
  async (_, options) => { calls++; return { ok: options?.method !== 'POST' || !failSave, json: async () => options?.method === 'POST' ? { error: 'Ошибка сервера' } : { publicKey: 'BA' } }; }
 );
 return { ...api, token, authReady, unsubscribed: () => unsubscribed, calls: () => calls };
}
test('ожидание восстановления сессии не отменяет подписку устройства', async () => {
 const f = fixture({ ready: false, owner: 'anixart:7' });
 await f.refreshPush();
 assert.equal(f.unsubscribed(), 0);
 assert.equal(f.calls(), 1);
});
test('сервер не сохранил подписку — успех не показывается', async () => {
 const f = fixture({ failSave: true, owner: 'anixart:7' });
 await f.refreshPush();
 assert.equal(await f.enablePush(), 'error');
 assert.equal(f.pushState.value, 'error');
 assert.equal(f.unsubscribed(), 1);
});
test('выход из аккаунта отключает подписку браузера', async () => {
 const f = fixture({ owner: 'anixart:7' });
 await f.refreshPush();
 assert.equal(f.pushState.value, 'on');
 f.token.set(null);
 await f.syncPushAccount();
 assert.equal(f.unsubscribed(), 1);
 assert.equal(f.pushState.value, 'off');
});
