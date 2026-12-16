import { timingSafeEqual } from 'node:crypto';
import { configured, database, decryptToken, anixartEvents, siteEvents, pendingEvents, sendPush, eventPayload } from './_lib/push.mjs';
import { notificationKey } from '../src/lib/notification-copy.js';

export const config = { maxDuration: 120 };

async function syncSiteEpisodes(db, userId) {
	const { data: profile, error: profileError } = await db.from('profiles').select('is_episode_notifications_enabled').eq('id', userId).single();
	if (profileError) throw profileError;
	if (profile.is_episode_notifications_enabled === false) return;
	const { data: saved, error: markError } = await db.from('web_push_episode_marks').select('*').eq('user_id', userId).maybeSingle();
	if (markError) throw markError;
	const marks = saved?.marks || {};
	const { data: watching, error } = await db.from('lists').select('release_id').eq('user_id', userId).eq('status', 1).gt('release_id', saved?.cursor_id || 0).order('release_id').limit(20);
	if (error) throw error;
	const releases = await Promise.all(watching.map(async ({ release_id }) => {
		try {
			const response = await fetch(`https://api.anixart.app/release/${release_id}`, {
				headers: { 'User-Agent': 'AnixartApp/9.0' },
				signal: AbortSignal.timeout(8000)
			});
			if (!response.ok) return null;
			return (await response.json()).release;
		} catch { return null; }
	}));
	for (const release of releases) {
		const update = release?.episode_last_update || {};
		const stamp = Number(update.last_episode_update_date) || 0;
		if (!release?.id || !stamp) continue;
		const known = Number(marks[release.id]) || 0;
		if (known && stamp > known) {
			const epBody = update.last_episode_update_name
				? `Вышла ${update.last_episode_update_name}`
				: 'Серия доступна к просмотру.';
			const { error: insertError } = await db.from('notifications').insert({ user_id: userId, actor_id: userId, type: 'episode', title: `Новая серия: ${release.title_ru || release.title}`, body: epBody, release_id: release.id, image: release.image, url: `/release/${release.id}`, event_key: `episode:${release.id}:${stamp}` });
			if (insertError && insertError.code !== '23505') continue;
		}
		marks[release.id] = stamp;
	}
	const { error: saveError } = await db.from('web_push_episode_marks').upsert({ user_id: userId, marks, cursor_id: watching.length === 20 ? watching.at(-1).release_id : 0 });
	if (saveError) throw saveError;
}

export default async function handler(req, res) {
	res.setHeader('Cache-Control', 'no-store');
	if (!configured()) return res.status(503).json({ error: 'Push не настроен' });
	const supplied = Buffer.from(String(req.headers.authorization || ''));
	const expected = Buffer.from(`Bearer ${process.env.CRON_SECRET}`);
	if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return res.status(401).end();
	if (!['POST', 'GET'].includes(req.method)) return res.status(405).end();
	const db = database();
	const { data: claimed, error: lockError } = await db.rpc('claim_web_push_dispatch');
	if (lockError) return res.status(503).json({ error: 'Хранилище недоступно' });
	if (!claimed) return res.status(202).json({ busy: true });
	const started = Date.now();
	let sent = 0, failed = 0;
	try {
		const { error: cleanupError } = await db.from('web_push_subscriptions').delete().lt('expires_at', new Date().toISOString());
		if (cleanupError) throw cleanupError;
		const { data: subscriptions, error } = await db.from('web_push_subscriptions').select('*').order('last_checked_at').limit(20);
		if (error) throw error;
		const siteSynced = new Set();
		for (const item of subscriptions) {
			if (Date.now() - started > 80000) break;
			try {
				const { error: touchError } = await db.from('web_push_subscriptions').update({ last_checked_at: new Date().toISOString() }).eq('id', item.id);
				if (touchError) throw touchError;
				let rows;
				if (item.kind === 'site') {
					if (!siteSynced.has(item.user_id)) {
						await syncSiteEpisodes(db, item.user_id);
						siteSynced.add(item.user_id);
					}
					rows = await siteEvents(db, item.user_id);
				} else {
					const token = decryptToken(item.token_encrypted);
					rows = await anixartEvents(token);
				}
				const seen = new Set(item.seen);
				for (const row of pendingEvents(rows, item.seen, item.kind).reverse()) {
					if (Date.now() - started > 95000) break;
					await sendPush(item.subscription, eventPayload(row, item.kind));
					seen.add(notificationKey(row));
					sent++;
					// Подтверждаем каждую доставку: ошибка следующей не повторит всю пачку.
					const { error: seenError } = await db.from('web_push_subscriptions').update({ seen: [...seen].slice(-400) }).eq('id', item.id);
					if (seenError) throw seenError;
				}
			} catch (error) {
				failed++;
				if (error.statusCode === 404 || error.statusCode === 410) await db.from('web_push_subscriptions').delete().eq('id', item.id);
				console.warn('web push dispatch failed', { id: item.id, status: error.statusCode || 'upstream' });
			}
		}
		return res.json({ sent, failed });
	} catch {
		return res.status(503).json({ error: 'Не удалось проверить события' });
	} finally {
		await db.from('web_push_dispatch_lock').update({ locked_until: new Date().toISOString() }).eq('id', true);
	}
}
