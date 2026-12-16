import { get } from 'svelte/store';
import { supabase } from '$lib/supabase';
import { siteSession } from '$lib/stores/auth';
import { notify } from '$lib/notifications';
import { currentSiteName } from '$lib/stores/auth';
import { isSiteId } from '$lib/siteprofile';

// Система друзей для аккаунтов сайта (Supabase, таблица friendships).

function uid() {
	return get(siteSession)?.user?.id || null;
}

async function profilesByIds(ids) {
	if (!ids.length) return {};
	const { data } = await supabase.from('profiles').select('id, username, avatar_url').in('id', ids);
	const map = {};
	for (const p of data || []) map[p.id] = p;
	return map;
}

/** Поиск пользователей по нику (кроме себя). */
export async function searchUsers(query) {
	if (!supabase || !uid() || !query?.trim()) return [];
	const { data } = await supabase
		.from('profiles')
		.select('id, username, avatar_url')
		.ilike('username', `%${query.trim()}%`)
		.neq('id', uid())
		.limit(15);
	return data || [];
}

/** Принятые друзья. */
export async function listFriends() {
	if (!supabase || !uid()) return [];
	const { data } = await supabase
		.from('friendships')
		.select('requester, addressee')
		.eq('status', 'accepted')
		.or(`requester.eq.${uid()},addressee.eq.${uid()}`);
	const ids = (data || []).map((r) => (r.requester === uid() ? r.addressee : r.requester));
	const map = await profilesByIds(ids);
	return ids.map((id) => map[id]).filter(Boolean);
}

/** Входящие заявки (мне). */
export async function listIncoming() {
	if (!supabase || !uid()) return [];
	const { data } = await supabase
		.from('friendships')
		.select('requester')
		.eq('addressee', uid())
		.eq('status', 'pending');
	const ids = (data || []).map((r) => r.requester);
	const map = await profilesByIds(ids);
	return ids.map((id) => map[id]).filter(Boolean);
}

/** Исходящие заявки (от меня). */
export async function listOutgoing() {
	if (!supabase || !uid()) return [];
	const { data } = await supabase
		.from('friendships')
		.select('addressee')
		.eq('requester', uid())
		.eq('status', 'pending');
	const ids = (data || []).map((r) => r.addressee);
	const map = await profilesByIds(ids);
	return ids.map((id) => map[id]).filter(Boolean);
}

/** Отправить заявку в друзья. */
export async function sendRequest(userId) {
	const me = uid();
	if (!supabase || !me) throw new Error('Нет аккаунта');
	if (!isSiteId(userId) || userId === me) throw new Error('Некорректный пользователь');
	// Не перетираем уже принятую дружбу обратно в pending.
	const existing = await friendStatusWith(userId);
	if (existing === 'friends' || existing === 'outgoing') return;
	const { error } = await supabase
		.from('friendships')
		.insert({ requester: me, addressee: userId, status: 'pending' });
	if (error && error.code !== '23505') throw error;
	notify(userId, {
		type: 'friend_request',
		title: `${currentSiteName() || 'Пользователь'} хочет добавить вас в друзья`,
		url: '/friends'
	});
}

/** Ответить на входящую заявку. */
export async function respondRequest(requesterId, accept) {
	const me = uid();
	if (!supabase || !me || !isSiteId(requesterId)) return;
	if (accept) {
		const { error } = await supabase
			.from('friendships')
			.update({ status: 'accepted' })
			.eq('requester', requesterId)
			.eq('addressee', me);
		if (error) throw error;
		// Своя встречная заявка, если она была, иначе навсегда останется
		// висеть в исходящих.
		await supabase
			.from('friendships')
			.delete()
			.eq('requester', me)
			.eq('addressee', requesterId)
			.eq('status', 'pending');
		notify(requesterId, {
			type: 'friend_accepted',
			title: `${currentSiteName() || 'Пользователь'} принял вашу заявку в друзья`,
			url: `/u/${me}`
		});
	} else {
		const { error } = await supabase
			.from('friendships')
			.delete()
			.eq('requester', requesterId)
			.eq('addressee', me);
		if (error) throw error;
	}
}

/** Удалить друга / отменить заявку (в любую сторону). */
export async function removeFriend(userId) {
	const me = uid();
	if (!supabase || !me || !isSiteId(userId)) return;
	const { error } = await supabase
		.from('friendships')
		.delete()
		.or(
			`and(requester.eq.${me},addressee.eq.${userId}),and(requester.eq.${userId},addressee.eq.${me})`
		);
	if (error) throw error;
}

/**
 * Отношение с пользователем: 'none' | 'outgoing' | 'incoming' | 'friends'.
 * Нужно профилю, чтобы кнопка знала, что предлагать.
 */
export async function friendStatusWith(userId) {
	const me = uid();
	if (!supabase || !me || !isSiteId(userId) || userId === me) return 'none';
	// Именно список, а не maybeSingle: строк может оказаться две — встречные
	// заявки в обе стороны ключом не запрещены. maybeSingle в этом случае
	// отдавал ошибку, статус получался 'none', и подружиться из профиля было
	// невозможно.
	const { data } = await supabase
		.from('friendships')
		.select('requester, addressee, status')
		.or(
			`and(requester.eq.${me},addressee.eq.${userId}),and(requester.eq.${userId},addressee.eq.${me})`
		);
	const rows = data || [];
	if (!rows.length) return 'none';
	if (rows.some((r) => r.status === 'accepted')) return 'friends';
	// При встречных заявках показываем входящую: её можно принять одним нажатием.
	if (rows.some((r) => r.addressee === me)) return 'incoming';
	return 'outgoing';
}
