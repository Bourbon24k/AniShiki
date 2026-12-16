import { get } from 'svelte/store';
import { supabase } from '$lib/supabase';
import { siteSession, siteProfile } from '$lib/stores/auth';
import { getApi } from '$lib/api';
import { showLocalNotification } from '$lib/pwa';

// Уведомления аккаунта сайта: заявки в друзья, комментарии и новые серии.
//
// Серии проверяются на клиенте: крона нет, поэтому при заходе сверяем дату
// последнего обновления эпизодов у тайтлов из списка «Смотрю» с отметкой,
// сохранённой в прошлый раз. Первый проход только расставляет отметки, чтобы
// не завалить человека уведомлениями обо всём сразу.

const EPISODE_MARK_KEY = 'episode_marks';
const EPISODE_SYNC_KEY = 'episode_sync_at';
const SYNC_INTERVAL = 30 * 60 * 1000; // не чаще раза в полчаса
const SYNC_LIMIT = 12; // столько тайтлов проверяем за проход

export { notificationCopy, anixartNotificationCopy } from './notification-copy.js';

/**
 * Подписка на вставки в таблицу уведомлений. До этого новые строки становились
 * видны только после ручного открытия экрана «События»; теперь бейдж и шторка
 * ОС обновляются в момент прихода события.
 */
export function watchNotifications(userId, onInsert) {
	if (!supabase || !userId) return () => {};
	const channel = supabase
		.channel(`notifications:${userId}`)
		.on(
			'postgres_changes',
			{ event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
			(payload) => onInsert?.(payload.new)
		)
		.subscribe((status) => {
			if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
				console.warn('notifications realtime', status);
			}
		});
	return () => supabase.removeChannel(channel);
}

function uid() {
	return get(siteSession)?.user?.id || null;
}

const PREFERENCE_BY_TYPE = {
	episode: 'is_episode_notifications_enabled',
	related_release: 'is_related_release_notifications_enabled',
	comment: 'is_comment_notifications_enabled',
	collection_comment: 'is_my_collection_comment_notifications_enabled',
	report: 'is_report_process_notifications_enabled'
};

/** Проверяет подписку получателя до создания строки, как это делает Anixart. */
async function recipientAllows(userId, type) {
	const field = PREFERENCE_BY_TYPE[type];
	if (!field || !userId || userId === uid()) return true;
	const { data, error } = await supabase.from('profiles').select(field).eq('id', userId).maybeSingle();
	// Старые профили, на которых миграция ещё не появилась, не лишаем
	// уведомлений: отсутствие поля означает стандартное «включено».
	if (error || !data || data[field] == null) return true;
	return Boolean(data[field]);
}

export async function listNotifications(limit = 50) {
	if (!supabase || !uid()) return [];
	const { data } = await supabase
		.from('notifications')
		.select('*')
		.eq('user_id', uid())
		.order('created_at', { ascending: false })
		.limit(limit);
	return data || [];
}

export async function unreadCount() {
	if (!supabase || !uid()) return 0;
	const { count } = await supabase
		.from('notifications')
		.select('id', { count: 'exact', head: true })
		.eq('user_id', uid())
		.eq('is_read', false);
	return count || 0;
}

export async function markRead(id) {
	if (!supabase || !uid()) return;
	await supabase.from('notifications').update({ is_read: true }).eq('id', id).eq('user_id', uid());
}

export async function markAllRead() {
	if (!supabase || !uid()) return;
	await supabase
		.from('notifications')
		.update({ is_read: true })
		.eq('user_id', uid())
		.eq('is_read', false);
}

export async function removeNotification(id) {
	if (!supabase || !uid()) return;
	await supabase.from('notifications').delete().eq('id', id).eq('user_id', uid());
}

/**
 * Создать уведомление другому пользователю от своего имени.
 * @param {string} userId кому
 * @param {{ type: string, title: string, body?: string, releaseId?: number, image?: string, url?: string }} payload
 */
export async function notify(userId, { type, title, body, releaseId, image, url }) {
	if (!supabase || !uid() || !userId) return;
	try {
		if (!(await recipientAllows(userId, type))) return false;
		const { error } = await supabase.from('notifications').insert({
			user_id: userId,
			actor_id: uid(),
			type,
			title,
			body: body ?? null,
			release_id: releaseId ?? null,
			image: image ?? null,
			url: url ?? null
		});
		if (error) throw error;
		return true;
	} catch (e) {
		console.error('notify', e);
		return false;
	}
}

/** Уведомление самому себе (новые серии). */
async function notifySelf(userId, { type, title, body, releaseId, image, url, eventKey }) {
	if (!supabase || !userId || uid() !== userId) return false;
	try {
		let { error } = await supabase.from('notifications').insert({
			user_id: userId,
			actor_id: userId,
			type,
			title,
			body: body ?? null,
			release_id: releaseId ?? null,
			image: image ?? null,
			url: url ?? null,
			event_key: eventKey
		});
		if (error?.code === '23505') return false;
		if (error?.code === 'PGRST204' || error?.code === '42703') {
			// До применения миграции новые серии продолжают работать локально.
			({ error } = await supabase.from('notifications').insert({ user_id: userId, actor_id: userId, type, title, body, release_id: releaseId, image, url }));
		}
		if (error) throw error;
		return true;
	} catch (e) {
		console.error('notify self', e);
		return false;
	}
}

function readMarks(userId) {
	if (!userId) return {};
	try {
		return JSON.parse(localStorage.getItem(`${EPISODE_MARK_KEY}:${userId}`) || '{}');
	} catch {
		return {};
	}
}

function writeMarks(userId, marks) {
	if (!userId) return;
	try {
		localStorage.setItem(`${EPISODE_MARK_KEY}:${userId}`, JSON.stringify(marks));
	} catch {
		/* приватный режим / переполнение */
	}
}

/** Сколько времени осталось до следующей допустимой проверки, мс. */
export function nextSyncIn() {
	const userId = uid();
	if (!userId) return 0;
	try {
		const last = Number(localStorage.getItem(`${EPISODE_SYNC_KEY}:${userId}`) || 0);
		return Math.max(0, SYNC_INTERVAL - (Date.now() - last));
	} catch {
		return 0;
	}
}

/** Разрешить следующей проверке пройти прямо сейчас (кнопка «Обновить»). */
export function forceNextSync() {
	const userId = uid();
	if (!userId) return;
	try {
		localStorage.removeItem(`${EPISODE_SYNC_KEY}:${userId}`);
	} catch {
		/* приватный режим */
	}
}

/**
 * Проверить тайтлы из списка «Смотрю» на новые серии и завести уведомления.
 * Безопасно звать на каждый заход: сама себя троттлит.
 */
export async function syncEpisodeNotifications() {
	const userId = uid();
	if (!supabase || !userId) return 0;
	if (get(siteProfile)?.is_episode_notifications_enabled === false) return 0;
	const api = getApi();
	if (!api) return 0;

	try {
		const last = Number(localStorage.getItem(`${EPISODE_SYNC_KEY}:${userId}`) || 0);
		if (Date.now() - last < SYNC_INTERVAL) return 0;
		localStorage.setItem(`${EPISODE_SYNC_KEY}:${userId}`, String(Date.now()));
	} catch {
		/* без localStorage просто идём дальше */
	}

	const { data } = await supabase
		.from('lists')
		.select('release_id, title')
		.eq('user_id', userId)
		.eq('status', 1)
		.order('updated_at', { ascending: false })
		.limit(SYNC_LIMIT);
	if (uid() !== userId) return 0;
	const watching = data || [];
	if (!watching.length) return 0;

	const marks = readMarks(userId);
	const firstRun = Object.keys(marks).length === 0;
	let created = 0;

	const releases = await Promise.all(
		watching.map((row) =>
			api.release
				.info(row.release_id, true)
				.then((d) => d?.release)
				.catch(() => null)
		)
	);
	if (uid() !== userId) return 0;

	for (const release of releases) {
		if (uid() !== userId) return created;
		if (!release?.id) continue;
		const update = release.episode_last_update || {};
		const stamp = Number(update.last_episode_update_date) || 0;
		if (!stamp) continue;
		const key = String(release.id);
		const known = Number(marks[key]) || 0;
		marks[key] = stamp;
		// Первый проход только запоминает состояние — уведомлять не о чем.
		if (firstRun || !known || stamp <= known) continue;
		const title = release.title_ru || release.title || 'Новая серия';
		const body = update.last_episode_update_name
			? `Вышла ${update.last_episode_update_name}`
			: 'Вышла новая серия';
		const url = `/release/${release.id}`;
		const inserted = await notifySelf(userId, {
			type: 'episode',
			title,
			body,
			eventKey: `episode:${release.id}:${stamp}`,
			releaseId: release.id,
			image: release.image || release.poster || null,
			url
		});
		if (!inserted) continue;
		// Локальная доставка возможна только пока браузер исполняет страницу.
		// Если разрешения нет, вызов молча вернёт false.
		showLocalNotification({ title, body, url, tag: `episode-${release.id}` }).catch(() => {});
		created += 1;
	}

	if (uid() === userId) writeMarks(userId, marks);
	return created;
}
