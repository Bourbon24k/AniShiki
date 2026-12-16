<script>
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';
	import { getApi } from '$lib/api';
	import { userToken } from '$lib/stores';
	import { authReady, siteSession } from '$lib/stores/auth';
	import { listFavorites, listByStatus } from '$lib/sitedata';
	import GridList from '$lib/components/GridList.svelte';
	import Spinner from '$lib/components/Spinner.svelte';

	$: siteOnly = !$userToken && !!$siteSession;
	$: accountKey = $userToken ? `anixart:${$userToken.id}` : $siteSession ? `site:${$siteSession.user.id}` : 'guest';
	let mounted = false;
	let loadedAccount = undefined;
	$: if (mounted && ($authReady || $userToken) && accountKey !== loadedAccount) {
		loadedAccount = accountKey;
		load(true);
	}

	// Категории-статусы важнее «избранного» — они идут первыми.
	const cats = [
		{ key: 1, label: 'Смотрю', color: 'var(--watching-color)' },
		{ key: 2, label: 'В планах', color: 'var(--plan-color)' },
		{ key: 3, label: 'Просмотрено', color: 'var(--completed-color)' },
		{ key: 4, label: 'Отложено', color: 'var(--hold-on-color)' },
		{ key: 5, label: 'Брошено', color: 'var(--dropped-color)' },
		{ key: 'fav', label: 'Избранное', color: 'var(--primary-color)' }
	];

	let active = /** @type {number | 'fav'} */ (1);
	let items = [];
	let pageNum = 0;
	let loading = true;
	let loadingMore = false;
	let hasMore = true;

	async function load(reset = true) {
		if (siteOnly) {
			loading = true;
			try {
				items = active === 'fav' ? await listFavorites() : await listByStatus(active);
			} catch (e) {
				console.error('site bookmarks', e);
				items = [];
			} finally {
				hasMore = false;
				loading = false;
			}
			return;
		}
		if (!$userToken) {
			loading = false;
			return;
		}
		if (reset) {
			pageNum = 0;
			items = [];
			hasMore = true;
			loading = true;
		}
		try {
			const api = getApi();
			let data;
			if (active === 'fav') {
				data = await api.profile.getFavorites({ page: pageNum, sort: 1 });
			} else {
				data = await api.profile.getBookmarks({
					id: $userToken.id,
					type: active,
					sort: 1,
					filter_announce: 0,
					page: pageNum
				});
			}
			const list = data?.content || [];
			items = reset ? list : [...items, ...list];
			const pages = Number(data?.total_page_count) || 0;
			hasMore = pages > 0 ? pageNum < pages - 1 : list.length >= 25;
		} catch (e) {
			console.error('bookmarks', e);
			hasMore = false;
		}
		loading = false;
		loadingMore = false;
	}
	function more() {
		if (!hasMore || loadingMore) return;
		loadingMore = true;
		pageNum++;
		load(false);
	}
	function pick(key) {
		active = key;
		if (browser) goto(`/bookmarks?type=${key}`, { replaceState: true, keepFocus: true, noScroll: true });
		load(true);
	}

	onMount(() => {
		const t = $page.url.searchParams.get('type');
		if (t === 'fav') {
			active = 'fav';
		} else if (t) {
			const n = Number(t);
			if ([1, 2, 3, 4, 5].includes(n)) active = n;
		}
		mounted = true;
	});
</script>

<svelte:head><title>Закладки — AniShiki</title></svelte:head>

<div class="page">
	<h1>Закладки</h1>

	{#if !$authReady && !$userToken}
		<Spinner center label="Загрузка…" />
	{:else if !$userToken && !$siteSession}
		<div class="empty">
			<p>Войдите, чтобы видеть закладки</p>
			<a class="btn" href="/login">Войти</a>
		</div>
	{:else}
		<div class="tabs no-scrollbar">
			{#each cats as c}
				<button class="tab" class:active={active === c.key} on:click={() => pick(c.key)}>
					<span class="dot" style={`background:${c.color}`}></span>
					{c.label}
				</button>
			{/each}
		</div>
		<div class="list">
			<GridList {items} {loading} {loadingMore} onMore={more} empty="В этой категории пусто" />
		</div>
	{/if}
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		height: 100%;
		max-width: 1500px;
		margin: 0 auto;
		padding: 20px 24px 0;
	}
	h1 {
		font-size: 30px;
		font-weight: 800;
		margin-bottom: 16px;
	}
	.tabs {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		margin-bottom: 18px;
		flex-shrink: 0;
	}
	.tab {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		white-space: nowrap;
		padding: 9px 15px;
		border: 1px solid var(--glass-border);
		background: var(--alt-background-color);
		color: var(--secondary-text-color);
		border-radius: 11px;
		cursor: pointer;
		font-weight: 600;
		font-size: 13px;
		transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
	}
	.tab:hover:not(.active) {
		border-color: var(--control-border);
		color: var(--text-color);
	}
	.tab .dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.tab.active .dot {
		background: #fff !important;
	}
	.tab.active {
		background: var(--primary-color);
		color: #fff;
		border-color: transparent;
	}
	.list {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
		padding-bottom: 24px;
	}
	.empty {
		text-align: center;
		padding: 80px 20px;
		color: var(--secondary-text-color);
	}
	.empty .btn {
		display: inline-block;
		margin-top: 14px;
		padding: 12px 24px;
		background: var(--primary-color);
		color: #fff;
		border-radius: 12px;
		font-weight: 600;
	}
	@media (max-width: 768px) {
		.page {
			padding: 14px 12px 0;
		}
		h1 {
			font-size: 24px;
		}
	}
</style>
