<script>
	import { page } from '$app/stores';
	import { getApi } from '$lib/api';
	import { dedupeById } from '$lib/utils';
	import CollectionCard from '$lib/components/CollectionCard.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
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
			const data = await getApi().collection.getUserCollections(targetId, pageNum);
			if (targetId !== id) return;
			const list = data?.content || [];
			items = dedupeById(reset ? list : [...items, ...list]);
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
	$: if (id) load(true, id);
	else {
		items = [];
		loading = false;
	}
</script>

<ProfileSubPage backHref={`/profile/${id}`} title="Коллекции">
	{#if loading}
		<Spinner center label="Загрузка…" />
	{:else if items.length === 0}
		<p class="empty">Нет коллекций</p>
	{:else}
		<div class="grid">{#each items as c (c.id)}<CollectionCard collection={c} />{/each}</div>
		{#if hasMore}
			<div class="more-wrap">
				<button class="more-btn" on:click={more} disabled={loadingMore}>
					{loadingMore ? 'Загрузка…' : 'Показать ещё'}
				</button>
			</div>
		{/if}
	{/if}
</ProfileSubPage>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 18px;
	}
	.empty {
		text-align: center;
		padding: 60px;
		color: var(--secondary-text-color);
	}
	.more-wrap {
		display: flex;
		justify-content: center;
		padding: 20px 0 8px;
	}
	.more-btn {
		padding: 10px 22px;
		border: 1px solid var(--glass-border);
		border-radius: 12px;
		background: var(--alt-background-color);
		color: var(--text-color);
		font-weight: 600;
		font-size: 13.5px;
		cursor: pointer;
	}
	.more-btn:disabled {
		opacity: 0.6;
	}
	@media (max-width: 768px) {
		.grid {
			grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
			gap: 12px;
		}
	}
</style>
