<script>
	import Icon from './Icon.svelte';
	import { thumb } from '$lib/utils';
	export let collection;
	let imgFailed = false;
	$: cover = thumb(collection?.image || collection?.releases?.[0]?.image, { w: 400 });
	$: if (cover) imgFailed = false;
	// Коллекции аккаунта сайта живут на своём маршруте: id у них uuid, а не число.
	$: href = collection?.site ? `/c/${collection.id}` : `/collection/${collection.id}`;
</script>

<a class="ccard" {href}>
	<div class="cover">
		{#if cover && !imgFailed}
			<img src={cover} alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async" on:error={() => (imgFailed = true)} />
		{:else}
			<div class="ph"><Icon name="collection" size={32} /></div>
		{/if}
		<div class="shade"></div>
		<div class="overlay">
			<h3>{collection.title}</h3>
			<div class="meta">
				{#if collection.site}
					<span><Icon name="collection" size={13} /> {collection.release_count ?? 0}</span>
					{#if !collection.is_public}<span>Скрытая</span>{/if}
				{:else}
					<span><Icon name="bookmark" size={13} /> {collection.favorites_count ?? 0}</span>
					<span><Icon name="comment" size={13} /> {collection.comment_count ?? 0}</span>
				{/if}
			</div>
		</div>
	</div>
</a>

<style>
	.ccard {
		display: block;
		border-radius: 16px;
		overflow: hidden;
		transition: transform 0.2s ease;
	}
	.ccard:hover {
		transform: translateY(-4px);
	}
	.cover {
		position: relative;
		aspect-ratio: 16/10;
		background: var(--skeleton-background-color);
	}
	.cover img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.ph {
		width: 100%;
		height: 100%;
		display: grid;
		place-items: center;
		color: var(--third-text-color);
	}
	.shade {
		position: absolute;
		inset: 0;
		background: linear-gradient(to top, rgba(0, 0, 0, 0.85), transparent 60%);
	}
	.overlay {
		position: absolute;
		left: 14px;
		right: 14px;
		bottom: 12px;
	}
	.overlay h3 {
		font-size: 15px;
		font-weight: 700;
		color: #fff;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		text-shadow: 0 1px 6px rgba(0, 0, 0, 0.8);
	}
	.meta {
		display: flex;
		gap: 12px;
		margin-top: 6px;
		font-size: 12px;
		color: rgba(255, 255, 255, 0.85);
	}
	.meta span {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
</style>
