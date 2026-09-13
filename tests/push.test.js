import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSubscription, encryptToken, decryptToken, pendingEvents } from '../api/_lib/push.mjs';

test('подписка принимает только известные push-службы по HTTPS', () => {
 const keys = { p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64)]).toString('base64url'), auth: Buffer.alloc(16).toString('base64url') };
 assert.equal(validateSubscription({ endpoint: 'https://web.push.apple.com/Q/test', keys }).endpoint, 'https://web.push.apple.com/Q/test');
 for (const endpoint of ['https://127.0.0.1/push', 'https://web.push.apple.com.evil.test/push', 'http://fcm.googleapis.com/push', 'https://fcm.googleapis.com:444/push']) {
  assert.throws(() => validateSubscription({ endpoint, keys }));
 }
 assert.throws(() => validateSubscription({ endpoint: 'https://fcm.googleapis.com/push', keys: { auth: 'invalid', p256dh: 'invalid' } }));
});
test('токен шифруется с проверкой целостности', () => {
 const key = Buffer.alloc(32, 8).toString('base64');
 const value = encryptToken('private-token', key);
 assert.ok(!value.includes('private-token'));
 assert.equal(decryptToken(value, key), 'private-token');
 assert.throws(() => decryptToken(value, Buffer.alloc(32, 9).toString('base64')));
});
test('прочитанное и уже доставленное не отправляются снова', () => {
 const rows = [{ type: 'episode', id: 1, is_new: true }, { type: 'friend', id: 1, is_new: true }, { type: 'episode', id: 2, is_new: false }];
 assert.deepEqual(pendingEvents(rows, ['episode:1'], 'anixart').map(x => x.type), ['friend']);
});

test('без настроенного сервера API не обещает успешное подключение', async () => {
 const { default: handler } = await import('../api/push.js');
 const previous = process.env.PUSH_DELIVERY_ENABLED;
 process.env.PUSH_DELIVERY_ENABLED = 'false';
 let status;
 let body = { error: '' };
 const res = { setHeader() {}, status(code) { status = code; return this; }, json(value) { body = value; } };
 try {
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(status, 503);
  assert.match(body?.error || '', /не настроена/);
 } finally {
  if (previous === undefined) delete process.env.PUSH_DELIVERY_ENABLED;
  else process.env.PUSH_DELIVERY_ENABLED = previous;
 }
});
