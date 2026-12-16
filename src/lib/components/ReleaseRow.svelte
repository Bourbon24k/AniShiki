<script>
	import { onMount, onDestroy, tick } from 'svelte';
	import { dedupeById } from '$lib/utils';
	import AnimeCard from './AnimeCard.svelte';
	import Skeleton from './Skeleton.svelte';
	import Icon from './Icon.svelte';

	export let title = '';
	export let items = [];
	export let loading = false;
	export let href = null;
	export let numbered = false;
	export let subtitle = null;

	let scroller;
	let canPrev = false;
	let canNext = false;
	let ro;

	function syncNav() {
		if (!scroller) return;
		canPrev = scroller.scrollLeft > 4;
		canNext = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4;
	}

	function scrollBy(dir) {
		scroller?.scrollBy({ left: dir * scroller.clientWidth * 0.85, behavior: 'smooth' });
	}

	$: unique = dedupeById(items);
	$: if (scroller && (unique || loading)) {
		tick().then(syncNav);
	}

	onMount(() => {
		syncNav();
		if (scroller && typeof ResizeObserver !== 'undefined') {
			ro = new ResizeObserver(syncNav);
			ro.observe(scroller);
		}
	});
	onDestroy(() => ro?.disconnect());
</script>

<section class="row">
	{#if title}
		<header>
			<div class="titles">
				<h2>{title}</h2>
				{#if subtitle}<span class="subtitle">{subtitle}</span>{/if}
			</div>
			<div class="actions">
				{#if href}<a class="all" {href}>Все <Icon name="chevronRight" size={16} /></a>{/if}
				<button class="nav" on:click={() => scrollBy(-1)} disabled={!canPrev} aria-label="Назад"><Icon name="back" size={18} /></button>
				<button class="nav" on:click={() => scrollBy(1)} disabled={!canNext} aria-label="Вперёд"><Icon name="chevronRight" size={18} /></button>
			</div>
		</header>
	{/if}

	<div class="scroller no-scrollbar" bind:this={scroller} on:scroll={syncNav}>
		{#if loading}
			{#each Array(8) as _}
				<div class="cell sk-cell">
					<Skeleton aspect="2/3" radius="16px" />
					<Skeleton h="13px" w="84%" radius="6px" />
					<Skeleton h="11px" w="52%" radius="6px" />
				</div>
			{/each}
		{:else}
			{#each unique as anime, i (anime.id)}
				<div class="cell">
					<AnimeCard {anime} index={numbered ? i : null} />
				</div>
			{/each}
		{/if}
	</div>
</section>

<style>
	.row {
		margin: 0 0 34px;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 0 0 14px;
		padding: 0 4px;
	}
	.titles {
		min-width: 0;
	}
	h2 {
		font-size: 20px;
		font-weight: 700;
		letter-spacing: -0.3px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.subtitle {
		display: block;
		font-size: 12.5px;
		color: var(--third-text-color);
		margin-top: 1px;
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.all {
		display: flex;
		align-items: center;
		gap: 2px;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary-text-color);
		padding: 6px 8px;
		border-radius: 8px;
	}
	.all:hover {
		color: var(--primary-color);
	}
	.nav {
		width: 34px;
		height: 34px;
		display: grid;
		place-items: center;
		border: 1px solid var(--glass-border);
		background: var(--alt-background-color);
		color: var(--text-color);
		border-radius: 10px;
		cursor: pointer;
		transition: background 0.2s ease, opacity 0.2s ease, border-color 0.2s ease;
	}
	.nav:hover:not(:disabled) {
		background: var(--elevated-color);
		border-color: var(--control-border);
	}
	.nav:disabled {
		opacity: 0.32;
		cursor: default;
	}
	.sk-cell {
		display: flex;
		flex-direction: column;
		gap: 7px;
	}
	.scroller {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 168px;
		gap: 16px;
		overflow-x: auto;
		scroll-snap-type: x proximity;
		padding: 4px;
	}
	.cell {
		scroll-snap-align: start;
	}
	@media (max-width: 768px) {
		/* На телефоне десктопные отступы между рядами занимали заметную долю
		   экрана: полтора ряда пустоты на прокрутку. Сжимаем и промежуток
		   между рядами, и отбивку заголовка. */
		.row {
			margin-bottom: 18px;
		}
		header {
			margin-bottom: 9px;
			padding: 0 2px;
		}
		.scroller {
			grid-auto-columns: 134px;
			gap: 12px;
			padding: 2px;
		}
		h2 {
			font-size: 17px;
		}
		.nav {
			display: none;
		}
	}
</style>
