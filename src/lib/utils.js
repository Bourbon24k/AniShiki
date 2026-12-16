/**
 * Вспомогательные функции и справочники AniShiki.
 * Портировано из Bourbon24k/AniShiki (GPL-2.0).
 */

export const seasons = [null, 'Зима', 'Весна', 'Лето', 'Осень'];

export const endpointValues = [
	{ label: 'api.anixart.app', value: 'api.anixart.app' },
	{ label: 'api-s.anixsekai.com', value: 'api-s.anixsekai.com' }
];

export const themeValues = [
	{ label: 'AMOLED (чёрная)', value: 'amoled' },
	{ label: 'Тёмная', value: 'dark' },
	{ label: 'Светлая', value: 'light' }
];

export const bookmarkSortValues = [
	{ label: 'По дате: сначала новые', value: 1 },
	{ label: 'По дате: сначала старые', value: 2 },
	{ label: 'По году: сначала новые', value: 3 },
	{ label: 'По году: сначала старые', value: 4 },
	{ label: 'A → Z', value: 5 },
	{ label: 'Z → A', value: 6 }
];

export const privacyOptions = [
	{ label: 'Никто', value: 2 },
	{ label: 'Только друзья', value: 1 },
	{ label: 'Все пользователи', value: 0 }
];

export const sourceValues = [
	{ label: 'Не выбран', value: null },
	{ label: 'Kodik', value: 0 },
	{ label: 'Libria', value: 1 },
	{ label: 'Sibnet', value: 2 }
];

export const qualityValues = [
	{ label: '1080p', value: 1080 },
	{ label: '720p', value: 720 },
	{ label: '480p', value: 480 },
	{ label: '360p', value: 360 }
];

export const aspectRatioValues = [
	{ label: '16:9', value: '16-9' },
	{ label: '4:3', value: '4-3' },
	{ label: 'Заполнить', value: 'fit' }
];

export const playerSpeedValues = [
	{ label: '0.5x', value: 0.5 },
	{ label: '1x', value: 1.0 },
	{ label: '1.25x', value: 1.25 },
	{ label: '1.5x', value: 1.5 },
	{ label: '2x', value: 2.0 }
];

export const collectionSortValues = [
	{ label: 'В закладках', value: 0 },
	{ label: 'Лидеры рейтинга', value: 1 },
	{ label: 'Популярные за год', value: 2 },
	{ label: 'Популярные за сезон', value: 3 },
	{ label: 'Популярные за неделю', value: 4 },
	{ label: 'Недавно добавленные', value: 5 },
	{ label: 'Случайные', value: 6 }
];

/** Типы каталога для главной/поиска (status_id / category_id для release.filter). */
export const releaseTypes = [
	{ id: 0, label: 'Последние', filter: { sort: 0 } },
	{ id: 5, label: 'Популярные', filter: { sort: 3 } },
	{ id: 1, label: 'Онгоинги', filter: { sort: 0, status_id: 2 } },
	{ id: 2, label: 'Анонсы', filter: { sort: 0, status_id: 3 } },
	{ id: 3, label: 'Завершённые', filter: { sort: 0, status_id: 1 } },
	{ id: 4, label: 'Фильмы', filter: { sort: 0, category_id: 2 } }
];

export function getNumericWord(number, words) {
	const cases = [2, 0, 1, 1, 1, 2];
	return words[
		number % 100 > 4 && number % 100 < 20 ? 2 : cases[number % 10 < 5 ? number % 10 : 5]
	];
}

export function returnEpisodeString(anime) {
	const rawReleased = anime?.episodes_released;
	const rawTotal = anime?.episodes_total;
	const released = rawReleased != null && Number(rawReleased) > 0 ? Number(rawReleased) : null;
	const total = rawTotal != null && Number(rawTotal) > 0 ? Number(rawTotal) : null;
	if (released == null && total == null) return '?';
	if (released == null) return String(total);
	if (total == null || total === released) return String(released);
	return `${released} из ${total}`;
}

/** Счётчик с правильным русским склонением: «12 450 оценок», «3 тайтла». */
export function fmtCount(n, words) {
	const num = Math.max(0, Math.floor(Number(n) || 0));
	return `${fmtNum(num)} ${getNumericWord(num, words)}`;
}

export function getAgeRate(rate) {
	switch (rate) {
		case 2:
			return '6+';
		case 3:
			return '12+';
		case 4:
			return '16+';
		case 5:
			return '18+';
		case 1:
		default:
			return '0+';
	}
}

export function getStatusInfo(status) {
	switch (status?.id) {
		case 1:
			return { text: 'Завершён', color: 'var(--completed-color)' };
		case 2:
			return { text: 'Онгоинг', color: 'var(--watching-color)' };
		case 3:
			return { text: 'Анонс', color: 'var(--plan-color)' };
		default:
			return { text: status?.name || '', color: 'var(--gray-btn)' };
	}
}

export function getShortDate(timestamp) {
	const d = new Date(timestamp * 1000);
	const dd = String(d.getDate()).padStart(2, '0');
	const mm = String(d.getMonth() + 1).padStart(2, '0');
	return `${dd}.${mm}`;
}

export function returnTimeString(time, showYear = false) {
	const d = new Date(time);
	const mm = String(d.getMinutes()).padStart(2, '0');
	return `${d.getDate()} ${d.toLocaleString('ru-RU', { month: 'short' })} ${
		showYear ? d.getFullYear() : ''
	} в ${d.getHours()}:${mm}`;
}

/** Секунды → MM:SS или HH:MM:SS. */
export function returnFormatedTime(time) {
	if (!Number.isFinite(time) || time < 0) time = 0;
	const h = Math.floor(time / 3600);
	const m = Math.floor((time % 3600) / 60);
	const s = Math.floor(time % 60);
	const pad = (x) => String(x).padStart(2, '0');
	return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function returnSoonText(release) {
	if (release?.aired_on_date) {
		const d = new Date(release.aired_on_date * 1000);
		return `${d.getDate()} ${d.toLocaleDateString('ru-RU', { month: 'short' })} ${d.getFullYear()}`;
	}
	if (release?.year) {
		return `${seasons[release.season] ? `${seasons[release.season]}, ` : ''}${release.year} г.`;
	}
	return 'Скоро';
}

/** Время просмотра (в минутах) → { days, hours, minutes, short, long }. */
export function formatWatchTime(totalMinutes) {
	const m = Math.max(0, Math.floor(totalMinutes || 0));
	const days = Math.floor(m / 1440);
	const hours = Math.floor((m % 1440) / 60);
	const minutes = m % 60;
	const parts = [];
	if (days) parts.push(`${days} ${getNumericWord(days, ['день', 'дня', 'дней'])}`);
	if (hours) parts.push(`${hours} ${getNumericWord(hours, ['час', 'часа', 'часов'])}`);
	if (!days && minutes) parts.push(`${minutes} ${getNumericWord(minutes, ['минута', 'минуты', 'минут'])}`);
	// Краткая форма для большой карточки: ведущая единица + значение.
	let value, unit;
	if (days) {
		value = days;
		unit = getNumericWord(days, ['день', 'дня', 'дней']);
	} else if (hours) {
		value = hours;
		unit = getNumericWord(hours, ['час', 'часа', 'часов']);
	} else {
		value = minutes;
		unit = getNumericWord(minutes, ['минута', 'минуты', 'минут']);
	}
	// Часами удобнее сравнивать: «47 дней» звучит абстрактно, «1143 часа» — нет.
	const totalHours = Math.floor(m / 60);
	return {
		days,
		hours,
		minutes,
		value,
		unit,
		totalHours,
		hoursLong: `${fmtNum(totalHours)} ${getNumericWord(totalHours, ['час', 'часа', 'часов'])}`,
		long: parts.length ? parts.join(' ') : '0 минут'
	};
}

/** Число с разделителями тысяч (ru). */
export function fmtNum(n) {
	return (n || 0).toLocaleString('ru-RU');
}

/** Допустимые ширины оптимизатора Vercel (должны совпадать с images.sizes в vercel.json). */
const PROXY_SIZES = [64, 96, 128, 256, 320, 400, 480, 640, 720, 1080, 1280];
/** Только CDN Anixart проксируем — чужие хосты (аватары imgur и т.п.) оставляем как есть. */
const PROXY_HOST = /(?:^|\.)(?:anixmirai\.com|anixart\.(?:app|tv)|anixsekai\.com)$/i;

/**
 * Ресайз/конвертация обложек через same-origin оптимизатор Vercel (/_vercel/image).
 * Отдаётся с того же домена, что и приложение → доступен везде, где открывается сайт
 * (в т.ч. там, где CDN Anixart режется), плюс ресайз под карточку и WebP.
 * Чужие хосты и dev-режим возвращаются без изменений.
 * @param {string} url исходный URL картинки
 * @param {{w?: number, q?: number}} opts
 */
export function thumb(url, opts = {}) {
	if (!url || typeof url !== 'string') return url;
	if (!/^https?:\/\//i.test(url)) return url; // локальные ассеты, data:, blob:
	let host;
	try {
		host = new URL(url).hostname;
	} catch {
		return url;
	}
	if (!PROXY_HOST.test(host)) return url; // не CDN Anixart — без прокси
	if (import.meta.env.DEV) return url; // оптимизатор доступен только на Vercel, не на dev-сервере
	const { w = 320, q = 75 } = opts;
	const width = PROXY_SIZES.find((s) => s >= w) || PROXY_SIZES[PROXY_SIZES.length - 1];
	return `/_vercel/image?url=${encodeURIComponent(url)}&w=${width}&q=${q}`;
}

/** Список жанров строкой → массив. */
export function parseGenres(genres, limit = 6) {
	if (!genres) return [];
	if (Array.isArray(genres))
		return genres.slice(0, limit).map((g) => g?.name || g).filter(Boolean);
	return String(genres)
		.split(',')
		.map((g) => g.trim())
		.filter(Boolean)
		.slice(0, limit);
}

/** «5 минут назад» / «3 дня назад» / дата — как в клиенте Anixart. */
export function timeAgo(timestampSeconds) {
	const ms = Number(timestampSeconds) * 1000;
	if (!Number.isFinite(ms) || ms <= 0) return '';
	const diff = Math.max(0, (Date.now() - ms) / 1000);
	if (diff < 60) return 'только что';
	if (diff < 3600) {
		const m = Math.floor(diff / 60);
		return `${m} ${getNumericWord(m, ['минуту', 'минуты', 'минут'])} назад`;
	}
	if (diff < 86400) {
		const h = Math.floor(diff / 3600);
		return `${h} ${getNumericWord(h, ['час', 'часа', 'часов'])} назад`;
	}
	if (diff < 2592000) {
		const d = Math.floor(diff / 86400);
		return `${d} ${getNumericWord(d, ['день', 'дня', 'дней'])} назад`;
	}
	const date = new Date(ms);
	return `${date.getDate()} ${date.toLocaleDateString('ru-RU', { month: 'short' })} ${date.getFullYear()}`;
}

/** Отбросить повторы по ключу id (для keyed {#each} с выдачей API). */
export function dedupeById(list, getKey = (item) => item?.id ?? item?.['@id']) {
	const seen = new Set();
	return (list || []).filter((item) => {
		const key = getKey(item);
		if (key == null || seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
