<script>
	/**
	 * Главная.
	 *
	 * Тяжёлое место было в том, что страница на каждый заход дёргала шесть
	 * запросов сразу и рисовала все ряды разом. Теперь первый экран берётся из
	 * кэша каталога (мгновенно, если заходили недавно), остальные ряды грузятся
	 * по мере прокрутки, а подборки собираются отдельно и не задерживают показ.
	 */
	import { onMount } from 'svelte';
	import { userToken } from '$lib/stores';
	import { authReady, siteSession } from '$lib/stores/auth';
	import { getContinueWatching } from '$lib/personal';
	import { buildPicks } from '$lib/picks';
	import { catalogPageLive, clearCatalogCache } from '$lib/catalog';
	import Hero from '$lib/components/Hero.svelte';
	import ReleaseRow from '$lib/components/ReleaseRow.svelte';
	import LazyRow from '$lib/components/LazyRow.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const year = new Date().getFullYear();
	const month = new Date().getMonth() + 1;
	// Сезон Anixart: 1 — Зима (янв-мар), 2 — Весна (апр-июн), 3 — Лето (июл-сен), 4 — Осень (окт-дек).
	const season = month <= 3 ? 1 : month <= 6 ? 2 : month <= 9 ? 3 : 4;
	const seasonNames = [null, 'Зимний сезон', 'Весенний сезон', 'Летний сезон', 'Осенний сезон'];
	// Hero и «Популярные новинки» — реальная популярность (sort 3) текущего сезона
	// текущего года, без невышедших анонсов (status 3 / 0 серий). В начале нового
	// сезона, пока вышло мало тайтлов, мягко добираем популярными онгоингами года.
	const POPULAR_SEASON = { sort: 3, season, start_year: year, end_year: year };
	const POPULAR_ONGOING = { sort: 3, status_id: 2, start_year: year, end_year: year };

	function onlyReleased(list) {
		return (list || []).filter((r) => r && r.status?.id !== 3 && (r.episodes_released == null || r.episodes_released > 0));
	}

	let popular = [];
	let heroLoading = true;
	let failed = false;

	let watching = [];
	let watchingLoading = false;

	let picks = [];
	let picksLoading = true;

	$: heroItems = popular.slice(0, 6);
	// Исключаем тайтлы из «Популярных новинок» в рядах подборок даже если picks
	// пришли раньше, чем догрузился popular.
	$: popularIds = new Set(popular.map((r) => Number(r.id)));
	$: visiblePicks = picks
		.map((row) => ({ ...row, items: (row.items || []).filter((r) => !popularIds.has(Number(r.id))) }))
		.filter((row) => row.items.length >= 4);

	async function loadPopular() {
		failed = false;
		heroLoading = true;
		try {
			// Отдаёт кэш сразу и тихо обновляет его в фоне.
			const seasonal = onlyReleased(
				await catalogPageLive(POPULAR_SEASON, 0, (fresh) => {
					const released = onlyReleased(fresh);
					if (released.length >= 8) popular = released;
				})
			);
			if (seasonal.length >= 8) {
				popular = seasonal;
			} else {
				const ongoing = onlyReleased(await catalogPageLive(POPULAR_ONGOING, 0));
				const seen = new Set(seasonal.map((r) => r.id));
				popular = [...seasonal, ...ongoing.filter((r) => !seen.has(r.id))];
			}
			if (!popular.length) failed = true;
		} catch (e) {
			console.error('home popular', e);
			failed = true;
		}
		heroLoading = false;
	}

	let retryCount = 0;

	function retry() {
		retryCount += 1;
		clearCatalogCache();
		loadPopular();
		picksLoading = true;
		picksFor = undefined;
		syncPicks(($userToken && 'anixart') || $siteSession?.user?.id || null);
	}

	// «Продолжить просмотр»: сессия резолвится асинхронно, поэтому перезагружаем
	// список на каждую смену пользователя (вход и выход).
	let continueFor = undefined;
	$: if ($authReady) syncContinue(($userToken && 'anixart') || $siteSession?.user?.id || null);

	function syncContinue(key) {
		if (key === continueFor) return;
		continueFor = key;
		if (!key) {
			watching = [];
			watchingLoading = false;
			return;
		}
		watchingLoading = true;
		getContinueWatching()
			.then((r) => {
				if (key === continueFor) watching = r;
			})
			.catch((e) => {
				console.error('continue watching', e);
				if (key === continueFor) watching = [];
			})
			.finally(() => {
				if (key === continueFor) watchingLoading = false;
			});
	}

	// Подборки ждут готовности авторизации: без неё вкусы аккаунта не видны.
	let picksFor = undefined;
	$: if ($authReady) syncPicks(($userToken && 'anixart') || $siteSession?.user?.id || null);

	function syncPicks(key) {
		if (key === picksFor) return;
		picksFor = key;
		picksLoading = true;
		buildPicks({ max: 4, includeSeason: false, excludeIds: popular.map((r) => r.id) })
			.then((rows) => {
				if (key === picksFor) picks = rows;
			})
			.catch((e) => {
				console.error('picks', e);
				if (key === picksFor) picks = [];
			})
			.finally(() => {
				if (key === picksFor) picksLoading = false;
			});
	}

	onMount(loadPopular);
</script>

<svelte:head>
	<title>AniShiki — Главная</title>
</svelte:head>

<div class="home">
	{#if failed && !popular.length && !heroLoading}
		<div class="offline">
			<strong>Каталог сейчас недоступен</strong>
			<p>
				Сервер Anixart, откуда берутся тайтлы, не отвечает. Это не на нашей стороне — списки
				появятся, как только он поднимется.
			</p>
			<button on:click={retry}>Повторить</button>
		</div>
	{/if}

	{#if heroLoading && !popular.length}
		<div class="hero-sk"><Skeleton h="100%" radius="24px" /></div>
	{:else}
		<Hero items={heroItems} />
	{/if}

	{#if ($userToken || $siteSession) && (watchingLoading || watching.length)}
		<ReleaseRow
			title="Продолжить просмотр"
			items={watching}
			loading={watchingLoading && !watching.length}
			href="/history"
		/>
	{/if}

	<ReleaseRow
		title="Популярные новинки"
		subtitle={`${seasonNames[season]} ${year}`}
		items={popular}
		loading={heroLoading && !popular.length}
		numbered
		href={`/search?season=${season}&year=${year}`}
	/>

	{#if picksLoading}
		<ReleaseRow title="Подбираем для вас" loading={true} />
	{:else}
		{#each visiblePicks as row (row.id)}
			<ReleaseRow title={row.title} subtitle={row.subtitle} items={row.items} href={row.href} />
		{/each}
	{/if}

	{#key retryCount}
		<LazyRow title="Онгоинги" href="/search?type=1" load={() => catalogPageLive({ sort: 0, status_id: 2 }, 0)} />
		<LazyRow title="Анонсы" href="/search?type=2" load={() => catalogPageLive({ sort: 0, status_id: 3 }, 0)} />
		<LazyRow title="Завершённые" href="/search?type=3" load={() => catalogPageLive({ sort: 0, status_id: 1 }, 0)} />
		<LazyRow title="Фильмы" href="/search?type=4" load={() => catalogPageLive({ sort: 0, category_id: 2 }, 0)} />
		<LazyRow
			title="Высокие оценки"
			subtitle={`Лучшее за ${year - 2}–${year}`}
			href={`/search?sort=1&start_year=${year - 2}`}
			load={() => catalogPageLive({ sort: 1, start_year: year - 2 }, 0)}
		/>
	{/key}
</div>

<style>
	.home {
		max-width: 1500px;
		margin: 0 auto;
		padding: 16px 24px 48px;
	}
	.hero-sk {
		height: clamp(380px, 56vh, 560px);
		margin-bottom: 34px;
	}
	.offline {
		margin-bottom: 28px;
		padding: 22px 24px;
		border-radius: 18px;
		border: 1px solid var(--glass-border);
		background: var(--alt-background-color);
	}
	.offline strong {
		font-size: 17px;
	}
	.offline p {
		margin: 6px 0 14px;
		font-size: 13.5px;
		color: var(--secondary-text-color);
		max-width: 620px;
	}
	.offline button {
		padding: 10px 18px;
		border: none;
		border-radius: 10px;
		background: var(--primary-color);
		color: #fff;
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
	}
	@media (max-width: 768px) {
		.home {
			padding: 0 12px 24px;
		}
		.hero-sk {
			height: 460px;
			margin: 0 -12px 18px;
		}
	}
</style>
