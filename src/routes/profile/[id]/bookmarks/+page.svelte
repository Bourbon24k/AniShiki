<script>
	import { page } from '$app/stores';
	import { getApi } from '$lib/api';
	import GridList from '$lib/components/GridList.svelte';
	import ProfileSubPage from '$lib/components/ProfileSubPage.svelte';

	$: id = Number($page.params.id);
	const lists = [
		{ type: 1, label: 'Смотрю' },
		{ type: 2, label: 'В планах' },
		{ type: 3, label: 'Просмотрено' },
		{ type: 4, label: 'Отложено' },
		{ type: 5, label: 'Брошено' }
	];
	const initialType = Number($page.url.searchParams.get('type'));
	let activeType = [1, 2, 3, 4, 5].includes(initialType) ? initialType : 1;
	let items = [];
	let pageNum = 0;
	let loading = true;
	let loadingMore = false;
	let hasMore = true;

	async function load(reset = true, targetId = id) {
		if (reset) {
			pageNum = 0;
			items = [];
			hasMore = true;
			loading = true;
		}
		try {
			const data = await getApi().profile.getBookmarks({
				id: targetId,
				type: activeType,
				sort: 1,
				filter_announce: 0,
				page: pageNum
			});
			if (targetId !== id) return;
			const list = data?.content || [];
			items = reset ? list : [...items, ...list];
			const pages = Number(data?.total_page_count) || 0;
			hasMore = pages > 0 ? pageNum < pages - 1 : list.length >= 25;
		} catch (e) {
			console.error(e);
			if (targetId === id) hasMore = false;
		} finally {
			if (targetId === id) {
				loading = false;
				loadingMore = false;
			}
		}
	}
	function more() {
		if (!hasMore || loadingMore || !id) return;
		loadingMore = true;
		pageNum++;
		load(false, id);
	}
	function pick(t) {
		activeType = t;
		if (id) load(true, id);
	}
	$: if (id) load(true, id);
	else {
		items = [];
		loading = false;
	}
</script>

<ProfileSubPage backHref={`/profile/${id}`} title="Закладки">
	<div class="tabs no-scrollbar" slot="tabs">
		{#each lists as l}
			<button class="tab" class:active={activeType === l.type} on:click={() => pick(l.type)}>{l.label}</button>
		{/each}
	</div>
	<GridList {items} {loading} {loadingMore} onMore={more} empty="Список пуст" />
</ProfileSubPage>
