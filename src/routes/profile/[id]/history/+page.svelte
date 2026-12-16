<script>
	import { page } from '$app/stores';
	import { getApi } from '$lib/api';
	import { userToken } from '$lib/stores';
	import GridList from '$lib/components/GridList.svelte';
	import ProfileSubPage from '$lib/components/ProfileSubPage.svelte';

	$: id = Number($page.params.id);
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
			const api = getApi();
			// Своя история — release.getHistory; чужая — превью из профиля.
			if ($userToken?.id === targetId) {
				const data = await api.release.getHistory(pageNum);
				if (targetId !== id) return;
				const list = data?.content || [];
				items = reset ? list : [...items, ...list];
				const pages = Number(data?.total_page_count) || 0;
				hasMore = pages > 0 ? pageNum < pages - 1 : list.length >= 25;
			} else {
				const data = await api.profile.info(targetId);
				if (targetId !== id) return;
				items = data?.profile?.history || [];
				hasMore = false;
			}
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
	$: if (id) load(true, id);
	else {
		items = [];
		loading = false;
	}
</script>

<ProfileSubPage backHref={`/profile/${id}`} title="История просмотра">
	<GridList {items} {loading} {loadingMore} onMore={more} empty="История пуста" />
</ProfileSubPage>
