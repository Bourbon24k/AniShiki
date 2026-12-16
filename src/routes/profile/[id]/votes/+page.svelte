<script>
	import { page } from '$app/stores';
	import { getApi } from '$lib/api';
	import GridList from '$lib/components/GridList.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import ProfileSubPage from '$lib/components/ProfileSubPage.svelte';

	$: id = Number($page.params.id);
	let items = [];
	let pageNum = 0;
	let loading = true;
	let loadingMore = false;
	let hasMore = true;
	let isPrivate = false;

	async function load(reset = true, targetId = id) {
		if (reset) {
			pageNum = 0;
			items = [];
			hasMore = true;
			loading = true;
			isPrivate = false;
		}
		try {
			const data = await getApi().profile.getVotedReleases(targetId, pageNum);
			if (targetId !== id) return;
			// Элемент — это «плоский» релиз; оценка лежит в my_vote.
			const list = (data?.content || []).map((v) => ({
				...(v.release || v),
				your_vote: v.my_vote ?? v.vote ?? 0
			}));
			items = reset ? list : [...items, ...list];
			const pages = Number(data?.total_page_count) || 0;
			hasMore = pages > 0 ? pageNum < pages - 1 : list.length >= 25;
		} catch (e) {
			// Скрытая история оценок → сервер отвечает Bad Request с пустым телом.
			if (targetId === id) {
				if (reset && /bad request/i.test(String(e?.message))) isPrivate = true;
				else console.error(e);
				hasMore = false;
			}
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

<ProfileSubPage backHref={`/profile/${id}`} title="Оценки">
	{#if isPrivate}
		<div class="hidden-note">
			<Icon name="bookmark" size={32} />
			<p>История оценок скрыта настройками приватности пользователя.</p>
		</div>
	{:else}
		<GridList {items} {loading} {loadingMore} onMore={more} empty="Нет оценённых релизов" />
	{/if}
</ProfileSubPage>

<style>
	.hidden-note {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		text-align: center;
		padding: 70px 20px;
		color: var(--secondary-text-color);
	}
	.hidden-note :global(svg) {
		color: var(--third-text-color);
		opacity: 0.7;
	}
</style>
