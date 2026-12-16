import { get } from 'svelte/store';
import { supabase } from '$lib/supabase';
import { siteSession } from '$lib/stores/auth';
import { currentSiteName } from '$lib/stores/auth';
import { notify } from '$lib/notifications';
import { canonicalGenre } from '$lib/genres';

// Избранное и история для аккаунта сайта (Supabase). Используются, когда
// пользователь вошёл через сайт (нет/не используется аккаунт Anixart).

function uid() {
	return get(siteSession)?.user?.id || null;
}

/** Привести строку из БД к форме, понятной AnimeCard. */
function toCard(row) {
	return { id: row.release_id, title_ru: row.title, image: row.image };
}

/**
 * Жанры релиза строкой. Кладём их в каждую пользовательскую строку, чтобы
 * «любимые жанры» в профиле считались локально: иначе на каждый профиль
 * пришлось бы запрашивать у API карточку каждого релиза из списков.
 */
function genresOf(release) {
	const raw = release?.genres;
	if (!raw) return null;
	if (Array.isArray(raw)) {
		return raw.map((g) => (typeof g === 'string' ? g : g?.name)).filter(Boolean).join(', ') || null;
	}
	if (typeof raw === 'object') return raw.name || null;
	return String(raw) || null;
}

export async function listFavorites() {
	if (!supabase || !uid()) return [];
	const { data } = await supabase
		.from('favorites')
		.select('*')
		.eq('user_id', uid())
		.order('created_at', { ascending: false });
	return (data || []).map(toCard);
}

export async function isFavorite(releaseId) {
	if (!supabase || !uid()) return false;
	const { data } = await supabase
		.from('favorites')
		.select('release_id')
		.eq('user_id', uid())
		.eq('release_id', releaseId)
		.maybeSingle();
	return !!data;
}

export async function addFavorite(release) {
	if (!supabase || !uid()) throw new Error('Нет аккаунта');
	const { error } = await supabase.from('favorites').upsert({
		user_id: uid(),
		release_id: release.id,
		title: release.title_ru || release.title || null,
		image: release.image || null,
		genres: genresOf(release)
	});
	if (error) throw error;
}

export async function removeFavorite(releaseId) {
	if (!supabase || !uid()) return;
	await supabase.from('favorites').delete().eq('user_id', uid()).eq('release_id', releaseId);
}

export async function listHistory() {
	if (!supabase || !uid()) return [];
	const { data } = await supabase
		.from('history')
		.select('*')
		.eq('user_id', uid())
		.order('updated_at', { ascending: false });
	return (data || []).map(toCard);
}

/**
 * Сохранить/обновить позицию просмотра (включая точную секунду).
 * @param {any} release
 * @param {{ episodePosition?: number|null, sourceId?: number, dubberId?: number, seconds?: number, duration?: number }} [opts]
 */
export async function saveHistory(release, { episodePosition, sourceId, dubberId, seconds, duration } = {}) {
	if (!supabase || !uid()) return;
	/** @type {Record<string, any>} */
	const row = {
		user_id: uid(),
		release_id: release.id,
		title: release.title_ru || release.title || null,
		image: release.image || null,
		genres: genresOf(release),
		episodes_total: Number(release?.episodes_total) || Number(release?.episodes_released) || null,
		episode_position: episodePosition ?? null,
		source_id: sourceId ?? null,
		dubber_id: dubberId ?? null,
		updated_at: new Date().toISOString()
	};
	if (seconds != null) row.seconds = Math.floor(seconds);
	if (duration != null) row.duration = Math.floor(duration);
	await supabase.from('history').upsert(row);
}

/** Запись истории по релизу (для «продолжить с секунды»). */
export async function getHistoryEntry(releaseId) {
	if (!supabase || !uid()) return null;
	const { data } = await supabase
		.from('history')
		.select('*')
		.eq('user_id', uid())
		.eq('release_id', releaseId)
		.maybeSingle();
	return data || null;
}

/**
 * «Продолжить просмотр» — записи с ненулевой позицией.
 * Карточка ведёт сразу в плеер (он сам доматывает до сохранённой секунды)
 * и показывает номер серии с процентом просмотра.
 */
export async function listContinue(limit = 20) {
	if (!supabase || !uid()) return [];
	const { data } = await supabase
		.from('history')
		.select('*')
		.eq('user_id', uid())
		.gt('seconds', 0)
		.order('updated_at', { ascending: false })
		.limit(limit * 2);

	const cards = [];
	for (const row of data || []) {
		const seconds = Number(row.seconds) || 0;
		const duration = Number(row.duration) || 0;
		const percent = duration > 0 ? Math.round((seconds / duration) * 100) : 0;
		// Серия досмотрена до конца — продолжать в ней нечего.
		if (percent >= 95) continue;
		const episode = Number(row.episode_position);
		cards.push({
			...toCard(row),
			href: `/player/${row.release_id}`,
			progress: Math.min(99, percent),
			badge: episode > 0 ? `${episode} серия · ${fmtPosition(seconds)}` : fmtPosition(seconds)
		});
		if (cards.length >= limit) break;
	}
	return cards;
}

/** Секунды → «12:34» / «1:02:03». */
function fmtPosition(seconds) {
	const total = Math.max(0, Math.floor(seconds));
	const s = String(total % 60).padStart(2, '0');
	const m = Math.floor(total / 60) % 60;
	const h = Math.floor(total / 3600);
	return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * Материал для рекомендаций: что пользователю нравится и что он уже видел.
 * @returns {Promise<{ liked: number[], seen: Set<number>, genres: string[] }>}
 */
export async function tasteSeed() {
	if (!supabase || !uid()) return { liked: [], seen: new Set(), genres: [] };
	const [fav, rated, lists, hist] = await Promise.all([
		supabase.from('favorites').select('release_id, genres').eq('user_id', uid()).limit(100),
		supabase.from('ratings').select('release_id, vote, genres').eq('user_id', uid()).limit(200),
		supabase.from('lists').select('release_id, status, genres').eq('user_id', uid()).limit(200),
		supabase
			.from('history')
			.select('release_id')
			.eq('user_id', uid())
			.order('updated_at', { ascending: false })
			.limit(60)
	]);

	const seen = new Set();
	for (const source of [fav, rated, lists, hist]) {
		for (const row of source.data || []) if (row.release_id) seen.add(row.release_id);
	}

	const isHighVote = (v) => (v >= 4 && v <= 5) || v >= 8;

	// Собираем любимые жанры аккаунта сайта — ровно как у Anixart (preferred_genres).
	const genreTally = new Map();
	const addGenres = (rows, weight) => {
		for (const row of rows || []) {
			for (const raw of String(row.genres || '').split(',')) {
				const name = canonicalGenre(raw);
				if (!name) continue;
				genreTally.set(name, (genreTally.get(name) || 0) + weight);
			}
		}
	};
	addGenres((rated.data || []).filter((r) => isHighVote(Number(r.vote))), 2);
	addGenres(fav.data, 2);
	addGenres((lists.data || []).filter((r) => r.status === 3 || r.status === 1), 1);
	const genres = [...genreTally.entries()]
		.sort((a, b) => b[1] - a[1])
		.map(([name]) => name);

	// Приоритет: высокие оценки → избранное → «просмотрено»/«смотрю» → свежая история.
	const liked = [];
	const push = (id) => {
		if (id && !liked.includes(id)) liked.push(id);
	};
	for (const row of (rated.data || []).filter((r) => isHighVote(Number(r.vote)))) push(row.release_id);
	for (const row of fav.data || []) push(row.release_id);
	for (const row of (lists.data || []).filter((r) => r.status === 3 || r.status === 1)) push(row.release_id);
	for (const row of hist.data || []) push(row.release_id);

	return { liked, seen, genres };
}

// ── Списки по статусам (1 смотрю,2 в планах,3 просмотрено,4 отложено,5 брошено) ──

export async function getListStatus(releaseId) {
	if (!supabase || !uid()) return 0;
	const { data } = await supabase
		.from('lists')
		.select('status')
		.eq('user_id', uid())
		.eq('release_id', releaseId)
		.maybeSingle();
	return data?.status || 0;
}

export async function setListStatus(release, status) {
	if (!supabase || !uid()) throw new Error('Нет аккаунта');
	if (!status) {
		await supabase.from('lists').delete().eq('user_id', uid()).eq('release_id', release.id);
		return;
	}
	const { error } = await supabase.from('lists').upsert({
		user_id: uid(),
		release_id: release.id,
		status,
		title: release.title_ru || release.title || null,
		image: release.image || null,
		genres: genresOf(release),
		updated_at: new Date().toISOString()
	});
	if (error) throw error;
	logActivity('list', release, STATUS_LABEL[status] || '');
}

export async function listByStatus(status) {
	if (!supabase || !uid()) return [];
	const { data } = await supabase
		.from('lists')
		.select('*')
		.eq('user_id', uid())
		.eq('status', status)
		.order('updated_at', { ascending: false });
	return (data || []).map(toCard);
}

/** Счётчики по статусам + избранное + история (для профиля). */
export async function counts() {
	if (!supabase || !uid()) return {};
	/** @type {Record<string, number>} */
	const tally = { fav: 0, hist: 0, rated: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
	const u = uid();
	const [lists, fav, hist, rated] = await Promise.all([
		supabase.from('lists').select('status').eq('user_id', u),
		supabase.from('favorites').select('release_id').eq('user_id', u),
		supabase.from('history').select('release_id').eq('user_id', u),
		supabase.from('ratings').select('release_id').eq('user_id', u)
	]);
	for (const r of lists.data || []) tally[r.status] = (tally[r.status] || 0) + 1;
	tally.fav = (fav.data || []).length;
	tally.hist = (hist.data || []).length;
	tally.rated = (rated.data || []).length;
	return tally;
}

// ── Оценки (1..10) ──

export async function getRating(releaseId) {
	if (!supabase || !uid()) return 0;
	const { data } = await supabase
		.from('ratings')
		.select('vote')
		.eq('user_id', uid())
		.eq('release_id', releaseId)
		.maybeSingle();
	return data?.vote || 0;
}

export async function setRating(release, vote) {
	if (!supabase || !uid()) throw new Error('Нет аккаунта');
	if (!vote) {
		await supabase.from('ratings').delete().eq('user_id', uid()).eq('release_id', release.id);
		return;
	}
	const { error } = await supabase.from('ratings').upsert({
		user_id: uid(),
		release_id: release.id,
		vote,
		title: release.title_ru || release.title || null,
		image: release.image || null,
		genres: genresOf(release),
		updated_at: new Date().toISOString()
	});
	if (error) throw error;
	logActivity('rate', release, vote);
}

// ── Комментарии сайта (видны пользователям сайта) ──

export async function listComments(releaseId) {
	if (!supabase) return [];
	const { data } = await supabase
		.from('comments')
		.select('*')
		.eq('release_id', releaseId)
		.order('created_at', { ascending: false })
		.limit(200);
	const rows = data || [];
	const ids = [...new Set(rows.map((r) => r.user_id))];
	/** @type {Record<string, any>} */
	const profs = {};
	if (ids.length) {
		const { data: ps } = await supabase.from('profiles').select('id, username, avatar_url').in('id', ids);
		for (const p of ps || []) profs[p.id] = p;
	}
	return rows.map((r) => ({
		id: r.id,
		user_id: r.user_id,
		text: r.text,
		created_at: r.created_at,
		author: profs[r.user_id] || { username: 'Пользователь' }
	}));
}

export async function addComment(releaseId, text, { replyToUserId = null, release = null } = {}) {
	if (!supabase || !uid()) throw new Error('Нет аккаунта');
	const { data, error } = await supabase
		.from('comments')
		.insert({ user_id: uid(), release_id: releaseId, text })
		.select()
		.single();
	if (error) throw error;
	// У сайта раньше комментарий просто появлялся в базе: автор предыдущего
	// сообщения о нём не узнавал. Отвечаем ровно адресату, не рассылая всем,
	// кто когда-либо писал под релизом.
	if (replyToUserId && replyToUserId !== uid()) {
		const name = currentSiteName() || 'Пользователь';
		await notify(replyToUserId, {
			type: 'comment',
			title: `${name} ответил(а) на ваш комментарий`,
			body: text.trim().replace(/\s+/g, ' ').slice(0, 180),
			releaseId,
			image: release?.image || null,
			url: `/release/${releaseId}`
		});
	}
	return data;
}

export async function deleteComment(id) {
	if (!supabase || !uid()) return;
	await supabase.from('comments').delete().eq('id', id).eq('user_id', uid());
}

// ── Лента активности (своя + друзей) ──

const STATUS_LABEL = { 1: 'смотрит', 2: 'планирует', 3: 'посмотрел', 4: 'отложил', 5: 'бросил' };

/** Записать событие активности (видно друзьям). */
export async function logActivity(type, release, meta) {
	if (!supabase || !uid() || !release?.id) return;
	try {
		await supabase.from('activity').insert({
			user_id: uid(),
			type,
			release_id: release.id,
			title: release.title_ru || release.title || null,
			image: release.image || null,
			meta: meta != null ? String(meta) : null
		});
	} catch {}
}

/** Активность друзей (RLS отдаёт своё + друзей; своё исключаем). */
export async function friendsActivity() {
	if (!supabase || !uid()) return [];
	// Раньше запрос полагался на то, что RLS сама отдаст только своё и друзей.
	// Это перестало быть правдой: политика профиля открыла чтение активности
	// любого пользователя с незакрытой статистикой, и в ленту друзей начали
	// попадать посторонние. Круг задаём явно.
	const { data: links } = await supabase
		.from('friendships')
		.select('requester, addressee')
		.eq('status', 'accepted')
		.or(`requester.eq.${uid()},addressee.eq.${uid()}`);
	const friendIds = (links || []).map((r) => (r.requester === uid() ? r.addressee : r.requester));
	if (!friendIds.length) return [];
	const { data } = await supabase
		.from('activity')
		.select('*')
		.in('user_id', friendIds)
		.order('created_at', { ascending: false })
		.limit(40);
	const rows = data || [];
	const ids = [...new Set(rows.map((r) => r.user_id))];
	/** @type {Record<string, any>} */
	const profs = {};
	if (ids.length) {
		const { data: ps } = await supabase.from('profiles').select('id, username, avatar_url').in('id', ids);
		for (const p of ps || []) profs[p.id] = p;
	}
	return rows.map((r) => ({ ...r, author: profs[r.user_id] || { username: 'Пользователь' } }));
}

// ── Профиль ──

/** Загрузить файл аватара в Storage и вернуть публичный URL. */
export async function uploadAvatar(file) {
	if (!supabase || !uid()) throw new Error('Нет аккаунта');
	const name = String(file?.name || '');
	const ext = name.includes('.') ? name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg' : 'jpg';
	const path = `${uid()}/avatar_${Date.now()}.${ext}`;
	const { error } = await supabase.storage.from('avatars').upload(path, file, {
		upsert: true,
		cacheControl: '3600',
		contentType: file.type || undefined
	});
	if (error) throw error;
	const { data } = supabase.storage.from('avatars').getPublicUrl(path);
	return data.publicUrl;
}

/** Поля профиля, которые пользователь редактирует сам. */
const PROFILE_FIELDS = [
	'username',
	'avatar_url',
	'status',
	'vk_page',
	'tg_page',
	'tt_page',
	'inst_page',
	'discord_page',
	'is_stats_hidden',
	'is_counts_hidden',
	'is_social_hidden',
	'is_friend_requests_disallowed',
	'privacy_stats',
	'privacy_counts',
	'privacy_social',
	'privacy_friend_requests',
	'is_episode_notifications_enabled',
	'is_related_release_notifications_enabled',
	'is_comment_notifications_enabled',
	'is_my_collection_comment_notifications_enabled',
	'is_report_process_notifications_enabled'
];

/**
 * Обновить профиль. Принимает любое подмножество PROFILE_FIELDS — остальные
 * ключи молча отбрасываются, чтобы случайный лишний параметр не улетал в БД.
 * @param {Record<string, any>} [patch]
 */
export async function updateProfile(patch = {}) {
	if (!supabase || !uid()) throw new Error('Нет аккаунта');
	/** @type {Record<string, any>} */
	const clean = {};
	for (const key of PROFILE_FIELDS) if (patch[key] !== undefined) clean[key] = patch[key];
	if (!Object.keys(clean).length) return;
	const { error } = await supabase.from('profiles').update(clean).eq('id', uid());
	if (error) throw error;
}

/**
 * Отметка «был(а) в сети». Пишется не чаще раза в пять минут: страницы
 * дёргают её при каждом заходе, а точность до минуты профилю не нужна.
 */
let presenceAt = 0;
let presenceFor = null;
export async function touchPresence() {
	const me = uid();
	if (!supabase || !me) return;
	if (presenceFor === me && Date.now() - presenceAt < 5 * 60 * 1000) return;
	presenceFor = me;
	presenceAt = Date.now();
	await supabase
		.from('profiles')
		.update({ last_active_at: new Date().toISOString() })
		.eq('id', me);
}
