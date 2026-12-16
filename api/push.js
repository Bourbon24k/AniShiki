import { configured, database, authenticate, validateSubscription, encryptToken, hash, siteEvents, sendPush } from './_lib/push.mjs';
import { notificationKey } from '../src/lib/notification-copy.js';

export default async function handler(req, res) {
	res.setHeader('Cache-Control', 'no-store');
	if (!configured()) return res.status(503).json({ error: 'Фоновая доставка ещё не настроена на сервере' });
	const db = database();
	if (req.method === 'GET') {
		const { error } = await db.from('web_push_subscriptions').select('id', { head: true }).limit(1);
		if (error) return res.status(503).json({ error: 'Хранилище подписок пока недоступно' });
		return res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
	}
	if (!['POST', 'DELETE'].includes(req.method)) return res.status(405).end();
	let account;
	try { account = await authenticate(req, db); }
	catch { return res.status(401).json({ error: 'Не удалось проверить аккаунт. Войдите заново.' }); }
	try {
		const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
		const subscription = validateSubscription(body?.subscription);
		const id = hash(subscription.endpoint);
		if (req.method === 'DELETE') {
			const { error } = await db.from('web_push_subscriptions').delete().eq('id', id).eq('owner', account.owner);
			if (error) throw error;
			return res.json({ ok: true });
		}
		const { data: existing, error: readError } = await db.from('web_push_subscriptions').select('owner, subscription, seen').eq('id', id).maybeSingle();
		if (readError) throw readError;
		if (existing && (existing.owner !== account.owner || existing.subscription?.keys?.auth !== subscription.keys.auth)) return res.status(409).json({ error: 'Пересоздайте подписку для этого аккаунта' });
		const events = account.events || await siteEvents(db, account.userId);
		const record = {
			id, owner: account.owner, kind: account.kind, user_id: account.userId || null,
			token_encrypted: account.token ? encryptToken(account.token) : null,
			subscription, expires_at: new Date(Date.now() + 90 * 86400000).toISOString()
		};
		// Продление подписки не перетирает подтверждения параллельного отправителя.
		const { error } = existing
			? await db.from('web_push_subscriptions').update(record).eq('id', id).eq('owner', account.owner)
			: await db.from('web_push_subscriptions').insert({ ...record, seen: events.map(notificationKey) });
		if (error) throw error;
		if (body?.test === true) {
			await sendPush(subscription, { title: 'Уведомления подключены', body: 'Это проверка серверной доставки AniShiki.', url: '/notifications', tag: 'push-test' });
		}
		return res.json({ ok: true });
	} catch (error) {
		return res.status(400).json({ error: 'Не удалось сохранить или проверить подписку. Попробуйте ещё раз.' });
	}
}
