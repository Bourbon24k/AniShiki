import { writable, get } from 'svelte/store';
import { supabase, supabaseEnabled } from '$lib/supabase';

/** Сессия Supabase (свой аккаунт сайта). null — не авторизован. */
export const siteSession = writable(null);
/** Профиль из таблицы profiles: { id, username, avatar_url } | null */
export const siteProfile = writable(null);
export const authReady = writable(!supabaseEnabled);

let profileReq = 0;

async function loadProfile(userId) {
	const req = ++profileReq;
	if (!supabase || !userId) {
		siteProfile.set(null);
		return;
	}
	const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
	if (req !== profileReq || get(siteSession)?.user?.id !== userId) return;
	if (error) {
		console.error('load profile', error);
		return;
	}
	if (data) {
		siteProfile.set(data);
		return;
	}
	// Строки профиля может не оказаться: так было у всех, кто зарегистрировался
	// до появления триггера в базе. Без неё профиль отвечал «не найден», поэтому
	// заводим её на месте, а не полагаемся только на серверную сторону.
	const created = await createProfileRow(userId);
	if (req !== profileReq || get(siteSession)?.user?.id !== userId) return;
	siteProfile.set(created);
}

/** Создать недостающую строку профиля для текущего пользователя. */
async function createProfileRow(userId) {
	const session = get(siteSession);
	if (session?.user?.id !== userId) return null;
	const base =
		session.user.user_metadata?.username ||
		session.user.email?.split('@')[0] ||
		'user';
	// Ник уникален: при совпадении добавляем хвост идентификатора.
	for (const username of [base, `${base}${userId.slice(-4)}`]) {
		const { data, error } = await supabase
			.from('profiles')
			.insert({ id: userId, username })
			.select()
			.maybeSingle();
		if (data) return data;
		if (error?.code !== '23505') {
			console.error('create profile', error);
			return null;
		}
	}
	return null;
}

if (supabase) {
	supabase.auth
		.getSession()
		.then(({ data }) => {
			siteSession.set(data.session);
			if (data.session) loadProfile(data.session.user.id);
		})
		// Экраны ждут authReady, поэтому флаг обязан подняться даже при сбое сети.
		.catch((e) => console.error('auth session', e))
		.finally(() => authReady.set(true));
	supabase.auth.onAuthStateChange((_event, session) => {
		siteSession.set(session);
		loadProfile(session?.user?.id);
	});
}

/** Регистрация по email+пароль. Создаёт запись в profiles с username. */
export async function siteSignUp(email, password, username) {
	if (!supabase) throw new Error('Supabase не настроен');
	const { data, error } = await supabase.auth.signUp({
		email,
		password,
		options: { data: { username } }
	});
	if (error) throw error;
	// профиль создаёт триггер on_auth_user_created; upsert — подстраховка на
	// случай, если сессия появилась сразу и триггер ещё не отработал
	if (data.user && data.session) {
		await supabase.from('profiles').upsert({ id: data.user.id, username }).select();
		await loadProfile(data.user.id);
	}
	return data;
}

export async function siteSignIn(email, password) {
	if (!supabase) throw new Error('Supabase не настроен');
	const { data, error } = await supabase.auth.signInWithPassword({ email, password });
	if (error) throw error;
	return data;
}

export async function siteSignOut() {
	if (!supabase) return;
	await supabase.auth.signOut();
	siteSession.set(null);
	siteProfile.set(null);
}

/** Перечитать профиль текущего пользователя из БД. */
export async function refreshProfile() {
	const s = get(siteSession);
	if (s?.user?.id) await loadProfile(s.user.id);
}

/** Текущее отображаемое имя пользователя сайта (или null). */
export function currentSiteName() {
	const p = get(siteProfile);
	const s = get(siteSession);
	return p?.username || s?.user?.user_metadata?.username || s?.user?.email?.split('@')[0] || null;
}
