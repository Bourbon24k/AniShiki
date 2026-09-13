import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';
import { notificationCopy, anixartNotificationCopy, notificationKey } from '../../src/lib/notification-copy.js';

export const hash = (value) => createHash('sha256').update(value).digest('hex');
export function configured() {
	return process.env.PUSH_DELIVERY_ENABLED === 'true' && ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT', 'PUSH_TOKEN_KEY', 'CRON_SECRET'].every((key) => process.env[key]);
}
export function database() {
	return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
export function validateSubscription(value) {
	const url = new URL(value?.endpoint);
	const host = url.hostname;
	const allowed = host === 'web.push.apple.com' || host.endsWith('.push.apple.com') || host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com';
	if (!allowed || url.protocol !== 'https:' || url.port || url.username || url.password || url.hash || url.href.length > 2048) throw new Error('Некорректный адрес push-службы');
	const { p256dh, auth } = value.keys || {};
	if (typeof p256dh !== 'string' || typeof auth !== 'string' || !/^[\w-]+={0,2}$/.test(p256dh) || !/^[\w-]+={0,2}$/.test(auth) || Buffer.from(p256dh, 'base64url').length !== 65 || Buffer.from(p256dh, 'base64url')[0] !== 4 || Buffer.from(auth, 'base64url').length !== 16) throw new Error('Некорректные ключи подписки');
	return { endpoint: url.href, keys: { p256dh, auth } };
}
export function encryptToken(token, key = process.env.PUSH_TOKEN_KEY) {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'base64'), iv);
	const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
	return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}
export function decryptToken(value, key = process.env.PUSH_TOKEN_KEY) {
	const bytes = Buffer.from(value, 'base64');
	const cipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64'), bytes.subarray(0, 12));
	cipher.setAuthTag(bytes.subarray(12, 28));
	return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8');
}
export async function anixartEvents(token, page = 0) {
	const url = new URL(`/notification/all/${page}`, 'https://api.anixart.app');
	url.searchParams.set('token', token);
	const response = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'AnixartApp/9.0' } });
	if (!response.ok) throw new Error('Anixart недоступен');
	const data = await response.json();
	if (data.code !== 0 || !Array.isArray(data.content)) throw new Error('Не удалось проверить сессию Anixart');
	return data.content;
}
export async function authenticate(req, db) {
	const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
	if (!token || token.length > 4096) throw new Error('Войдите в аккаунт');
	if (req.headers['x-account-type'] === 'anixart') {
		const events = await anixartEvents(token);
		return { owner: `anixart:${hash(token)}`, kind: 'anixart', token, events };
	}
	const { data, error } = await db.auth.getUser(token);
	if (error || !data?.user) throw new Error('Войдите в аккаунт AniShiki');
	return { owner: `site:${data.user.id}`, kind: 'site', userId: data.user.id };
}
export function pendingEvents(rows, seen, kind) {
	const keys = new Set(seen);
	return rows.filter((row) => !keys.has(notificationKey(row)) && (kind === 'anixart' ? row.is_new : !row.is_read));
}
export async function sendPush(subscription, payload) {
	// Не передаём в журнал endpoint, ключи устройства или токен аккаунта.
	return webpush.sendNotification(validateSubscription(subscription), JSON.stringify(payload), {
		vapidDetails: { subject: process.env.VAPID_SUBJECT, publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY },
		TTL: 3600, urgency: 'normal', timeout: 10000
	});
}
export function eventPayload(row, kind) {
	const copy = kind === 'anixart' ? anixartNotificationCopy(row) : notificationCopy(row);
	return { title: copy.title, body: copy.body?.slice(0, 400), url: ('url' in copy ? copy.url : row.url) || '/notifications', tag: `${kind}-${notificationKey(row)}` };
}
export async function siteEvents(db, userId) {
	const { data, error } = await db.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(200);
	if (error) throw error;
	return data;
}
