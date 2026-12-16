<script>
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { getApi } from '$lib/api';
	import { dedupeById } from '$lib/utils';
	import { isSiteId } from '$lib/siteprofile';
	import ProfileGrid from '$lib/components/ProfileGrid.svelte';
	import Spinner from '$lib/components/Spinner.svelte';

	$: rawId = $page.params.id;
	$: id = Number(rawId);
	let friends = [];
	let pageNum = 0;
	let loading = true;
	let loadingMore = false;
	let hasMore = true;

	async function load(reset = true, targetId = id) {
		if (reset) {
			pageNum = 0;
			friends = [];
			hasMore = true;
			loading = true;
		}
		try {
			const data = await getApi().profile.getFriends({ id: targetId, page: pageNum });
			if (targetId !== id) return;
			const list = data?.content || [];
			friends = dedupeById(reset ? list : [...friends, ...list]);
			const pages = Number(data?.total_page_count) || 0;
			hasMore = pages > 0 ? pageNum < pages - 1 : list.length >= 25;
		} catch (e) {
			console.error('friends', e);
			if (targetId === id) hasMore = false;
		} finally {
			if (targetId === id) {
				loading = false;
				loadingMore = false;
			}
		}
	}

	function onScroll(e) {
		const el = e.target;
		if (hasMore && !loadingMore && id && el.scrollHeight - el.scrollTop - el.clientHeight < 500) {
			loadingMore = true;
			pageNum++;
			load(false, id);
		}
	}

	$: if (isSiteId(rawId)) {
		goto(`/u/${rawId}/friends`, { replaceState: true });
	} else if (id) {
		load(true, id);
	} else {
		friends = [];
		loading = false;
	}
</script>

<svelte:head><title>Друзья — AniShiki</title></svelte:head>

<div class="page" on:scroll={onScroll}>
	<div class="inner">
		<h1>Друзья</h1>
		{#if loading}
			<Spinner center label="Загрузка…" />
		{:else}
			<ProfileGrid profiles={friends} empty="Друзей пока нет" />
		{/if}
	</div>
</div>

<style>
	.page {
		height: 100%;
		overflow-y: auto;
	}
	.inner {
		max-width: 1100px;
		margin: 0 auto;
		padding: 24px;
	}
	h1 {
		font-size: 30px;
		font-weight: 800;
		margin-bottom: 22px;
	}
	@media (max-width: 768px) {
		.inner {
			padding: 16px 12px;
		}
		h1 {
			font-size: 24px;
		}
	}
</style>
