<script>
	import { onMount } from 'svelte';
	import { getApi } from '$lib/api';
	import { dedupeById } from '$lib/utils';
	import AnimeCard from '$lib/components/AnimeCard.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';

	const days = [
		['monday', 'Понедельник'],
		['tuesday', 'Вторник'],
		['wednesday', 'Среда'],
		['thursday', 'Четверг'],
		['friday', 'Пятница'],
		['saturday', 'Суббота'],
		['sunday', 'Воскресенье']
	];
	const todayIdx = (new Date().getDay() + 6) % 7;

	let data = null;
	let loading = true;
	let failed = false;
	let active = days[todayIdx][0];

	async function load() {
		loading = true;
		failed = false;
		try {
			data = await getApi().getSchedule();
			if (!data) failed = true;
		} catch (e) {
			console.error('schedule', e);
			failed = true;
		}
		loading = false;
	}

	onMount(load);
</script>

<svelte:head><title>Расписание — AniShiki</title></svelte:head>

<div class="page">
	<h1>Расписание</h1>

	<div class="day-tabs no-scrollbar">
		{#each days as [key, label], i}
			{@const cnt = data ? dedupeById(data[key]).length : null}
			<button class="day" class:active={active === key} class:today={i === todayIdx} on:click={() => (active = key)}>
				{#if i === todayIdx}<span class="today-dot" aria-hidden="true"></span>{/if}
				<span>{label}</span>
				{#if cnt != null}<span class="cnt">{cnt}</span>{/if}
			</button>
		{/each}
	</div>

	{#if loading}
		<div class="grid">
			{#each Array(12) as _}
				<div class="sk-card">
					<Skeleton aspect="2/3" radius="16px" />
					<Skeleton h="13px" w="82%" radius="6px" />
					<Skeleton h="11px" w="48%" radius="6px" />
				</div>
			{/each}
		</div>
	{:else if failed || !data}
		<div class="empty">
			<p>Не удалось загрузить расписание</p>
			<button class="retry" on:click={load}>Повторить</button>
		</div>
	{:else}
		{#each days as [key, label]}
			{#if active === key}
				{@const list = dedupeById(data[key])}
				{#if list.length}
					<div class="grid">
						{#each list as r (r.id)}<AnimeCard anime={r} />{/each}
					</div>
				{:else}
					<p class="empty">На {label.toLowerCase()} ничего не запланировано</p>
				{/if}
			{/if}
		{/each}
	{/if}
</div>

<style>
	.page {
		max-width: 1500px;
		margin: 0 auto;
		padding: 24px;
	}
	h1 {
		font-size: 30px;
		font-weight: 800;
		margin-bottom: 20px;
	}
	.day-tabs {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		margin-bottom: 24px;
		padding-right: 24px;
		-webkit-mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent 100%);
		mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent 100%);
	}
	.day {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		white-space: nowrap;
		padding: 10px 16px;
		border: 1px solid var(--glass-border);
		background: var(--alt-background-color);
		color: var(--secondary-text-color);
		border-radius: 12px;
		cursor: pointer;
		font-weight: 600;
		font-size: 14px;
		transition: border-color 0.16s ease, background 0.16s ease, color 0.16s ease;
	}
	.day:hover:not(.active) {
		border-color: var(--control-border);
		color: var(--text-color);
	}
	.day.today {
		border-color: color-mix(in srgb, var(--primary-color) 65%, var(--glass-border));
		color: var(--text-color);
	}
	.today-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--primary-color);
		flex-shrink: 0;
	}
	.day.active .today-dot {
		background: #fff;
	}
	.day .cnt {
		font-size: 11.5px;
		font-weight: 700;
		opacity: 0.72;
		font-variant-numeric: tabular-nums;
	}
	.day.active {
		background: var(--primary-color);
		color: #fff;
		border-color: transparent;
	}
	.sk-card {
		display: flex;
		flex-direction: column;
		gap: 7px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
		gap: 18px;
	}
	.empty {
		text-align: center;
		padding: 60px;
		color: var(--secondary-text-color);
	}
	.retry {
		margin-top: 14px;
		padding: 10px 20px;
		border: none;
		border-radius: 12px;
		background: var(--primary-color);
		color: #fff;
		font-weight: 700;
		cursor: pointer;
	}
	@media (max-width: 768px) {
		.page {
			padding: 16px 12px;
		}
		h1 {
			font-size: 24px;
		}
		.grid {
			grid-template-columns: repeat(auto-fill, minmax(108px, 1fr));
			gap: 12px;
		}
	}
</style>
