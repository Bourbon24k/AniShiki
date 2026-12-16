/**
 * Подборки для главной и обзора.
 *
 * Собирает актуальные и персональные ряды для обоих аккаунтов (Anixart и AniShiki)
 * и для гостей: живые рекомендации, текущий сезон, «похожее», свежие новинки в
 * любимых жанрах (за последние 2 года), короткие тайтлы и классику. Повторы
 * между соседними рядами и невышедшие анонсы отфильтровываются.
 */
import { get } from 'svelte/store';
import { getApi } from './api';
import { userToken } from './stores';
import { siteSession } from './stores/auth';
import { catalogPage } from './catalog';
import { FEATURED_GENRES } from './genres';
import { tasteSeed } from './sitedata';
import { getRecommendations } from './personal';

const ROW_LIMIT = 20;

/** Ответы приходят как {release: {...}} либо самим релизом. */
function unwrap(list) {
	return (list || []).map((x) => x?.release || x).filter((x) => x && x.id);
}

async function safe(promise, fallback) {
	try {
		return await promise;
	} catch (e) {
		console.error('picks', e);
		return fallback;
	}
}

/**
 * Текущий аниме-сезон Anixart: 1 — Зима (янв–мар), 2 — Весна (апр–июн),
 * 3 — Лето (июл–сен), 4 — Осень (окт–дек).
 * Раньше декабрь попадал в зиму и показывал прошлогодние/январские релизы.
 */
export function currentSeason() {
	const month = new Date().getMonth(); // 0..11
	if (month <= 2) return 1;
	if (month <= 5) return 2;
	if (month <= 8) return 3;
	return 4;
}

const SEASON_NAMES = { 1: 'Зимний', 2: 'Весенний', 3: 'Летний', 4: 'Осенний' };

/**
 * Вкусы пользователя: любимые жанры и то, что он уже смотрел.
 * У Anixart жанры приходят с сервера (preferred_genres), у AniShiki —
 * собираются из списков, оценок и избранного через tasteSeed().
 *
 * @returns {Promise<{ genres: string[], seen: Set<number>, liked: number[] }>}
 */
export async function tasteProfile() {
	const api = getApi();
	const token = get(userToken);
	if (api && token?.id) {
		const data = await safe(api.profile.info(Number(token.id)), null);
		const profile = data?.profile;
		if (profile) {
			const genres = [
				...(profile.preferred_genres || []),
				...(profile.preferred_themes || [])
			]
				.filter((g) => g?.name)
				.sort((a, b) => (b.percentage || 0) - (a.percentage || 0))
				.map((g) => g.name);
			const seen = new Set(unwrap(profile.history).map((r) => Number(r.id)));
			const liked = unwrap(profile.votes)
				.filter((r) => Number(r.my_vote ?? r.your_vote ?? r.vote ?? 0) >= 4)
				.map((r) => Number(r.id));
			return { genres: [...new Set(genres)], seen, liked };
		}
	}
	const { liked, seen, genres } = await safe(tasteSeed(), { liked: [], seen: new Set(), genres: [] });
	return {
		genres: genres || [],
		seen: seen instanceof Set ? seen : new Set(),
		liked: liked || []
	};
}

/** Только вышедшие релизы (без анонсов с 0 серий), не в списках и не показанные выше. */
function filterFresh(items, seen, shown) {
	return (items || []).filter((item) => {
		if (!item?.id) return false;
		const id = Number(item.id);
		if (seen.has(id) || shown.has(id)) return false;
		if (item.is_viewed === true || Number(item.profile_list_status) > 0) return false;
		if (item.status?.id === 3 || item.episodes_released === 0) return false;
		return true;
	});
}

/** Ряд подборки + регистрация показанных id, чтобы не плодить дубли между рядами. */
function pushRow(rows, shown, id, title, items, extra = {}) {
	const sliced = items.slice(0, ROW_LIMIT);
	for (const item of sliced) shown.add(Number(item.id));
	rows.push({ id, title, items: sliced, ...extra });
}

/**
 * Готовые актуальные ряды подборок. Персональные для обоих аккаунтов (Anixart и
 * AniShiki), а для гостей — свежая витрина последних лет, меняющаяся по дням.
 *
 * @param {{ max?: number, includeSeason?: boolean, includeClassics?: boolean, excludeIds?: number[] }} [opts]
 * @returns {Promise<Array<{id: string, title: string, subtitle?: string, href?: string, items: any[]}>>}
 */
export async function buildPicks({
	max = 6,
	includeSeason = true,
	includeClassics = false,
	excludeIds = []
} = {}) {
	const api = getApi();
	if (!api) return [];

	const loggedIn = Boolean(get(userToken) || get(siteSession));
	const taste = await tasteProfile();
	const year = new Date().getFullYear();
	const season = currentSeason();
	const shown = new Set((excludeIds || []).map(Number).filter(Boolean));
	const rows = [];

	// 1. Персональные рекомендации (Anixart /discover/recommendations или мульти-сид AniShiki).
	if (loggedIn) {
		const rec = await safe(getRecommendations(ROW_LIMIT + 10), { items: [], personal: false });
		const freshRec = filterFresh(rec.items, taste.seen, shown);
		if (freshRec.length >= 4) {
			pushRow(rows, shown, 'recommended', 'Рекомендации для вас', freshRec, {
				subtitle: rec.personal ? 'По вашим оценкам и просмотрам' : `Лучшее за ${year - 2}–${year}`,
				href: '/discover'
			});
		}
	}

	// 2. Сезон, который идёт прямо сейчас (на главной уже показан в «Популярных новинках»).
	if (includeSeason) {
		const seasonal = await safe(
			catalogPage({ sort: 3, season, start_year: year, end_year: year }),
			[]
		);
		const freshSeasonal = filterFresh(seasonal, taste.seen, shown);
		if (freshSeasonal.length >= 4) {
			pushRow(rows, shown, 'season', `${SEASON_NAMES[season]} сезон ${year}`, freshSeasonal, {
				subtitle: 'Выходит прямо сейчас',
				href: `/search?season=${season}&year=${year}`
			});
		}
	}

	// 3. «Похоже на …» — от конкретного понравившегося тайтла.
	if (taste.liked.length && rows.length < max) {
		const seedId = taste.liked[Math.floor(Math.random() * Math.min(taste.liked.length, 5))];
		const seed = await safe(api.release.info(seedId, true).then((d) => d?.release), null);
		const similar = filterFresh(
			unwrap([...(seed?.recommended_releases || []), ...(seed?.related_releases || [])]),
			taste.seen,
			shown
		);
		if (seed && similar.length >= 4) {
			pushRow(rows, shown, 'similar', `Похоже на «${seed.title_ru || seed.title_original}»`, similar, {
				subtitle: 'Потому что вам это понравилось',
				href: `/release/${seed.id}`
			});
		}
	}

	// 4. Актуальные новинки в любимых жанрах (за последние 2 года, без застоя 2010-х).
	const genres = taste.genres.length ? taste.genres : dailyGenres(2);
	for (const genre of genres.slice(0, 2)) {
		if (rows.length >= max) break;
		let items = await safe(catalogPage({ sort: 3, genres: [genre], start_year: year - 2 }), []);
		let fresh = filterFresh(items, taste.seen, shown);
		if (fresh.length < 4) {
			items = await safe(catalogPage({ sort: 3, genres: [genre] }), []);
			fresh = filterFresh(items, taste.seen, shown);
		}
		if (fresh.length >= 4) {
			pushRow(rows, shown, `genre:${genre}`, capitalize(genre), fresh, {
				subtitle: taste.genres.length
					? `Свежее в любимом жанре (${year - 2}–${year})`
					: `Жанр дня · ${year - 2}–${year}`,
				href: `/search?genre=${encodeURIComponent(genre)}`
			});
		}
	}

	// 5. Свежие короткие тайтлы — «на один вечер».
	if (rows.length < max) {
		const shorts = await safe(
			catalogPage({ sort: 3, episodes_from: 1, episodes_to: 12, start_year: year - 3 }),
			[]
		);
		const freshShorts = filterFresh(shorts, taste.seen, shown);
		if (freshShorts.length >= 4) {
			pushRow(rows, shown, 'shorts', 'На один вечер', freshShorts, {
				subtitle: `До 12 серий · ${year - 3}–${year}`,
				href: `/search?ep_from=1&ep_to=12&start_year=${year - 3}`
			});
		}
	}

	// 6. Классика — опционально (на /discover), чтобы главная оставалась свежей.
	if (includeClassics && rows.length < max) {
		const classics = await safe(catalogPage({ sort: 1, end_year: year - 5 }), []);
		const freshClassics = filterFresh(classics, taste.seen, shown);
		if (freshClassics.length >= 4) {
			pushRow(rows, shown, 'classics', 'Классика, мимо которой прошли', freshClassics, {
				subtitle: 'Высокие оценки, проверено временем',
				href: `/search?sort=1&end_year=${year - 5}`
			});
		}
	}

	return rows.slice(0, max);
}

/** Коллекции Anixart для витрины: популярные за текущий сезон (sort 3). */
export async function popularCollections(limit = 12) {
	const api = getApi();
	if (!api) return [];
	const data = await safe(api.collection.all(0, 3), null);
	return (data?.content || []).slice(0, limit);
}

/** Два жанра «на сегодня» — одинаковые в пределах суток, но разные день ото дня. */
function dailyGenres(count) {
	const day = Math.floor(Date.now() / 86400000);
	return Array.from({ length: count }, (_, i) => FEATURED_GENRES[(day + i * 7) % FEATURED_GENRES.length]);
}

function capitalize(value) {
	const s = String(value || '');
	return s.charAt(0).toUpperCase() + s.slice(1);
}
