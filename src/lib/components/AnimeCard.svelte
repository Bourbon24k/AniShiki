<script>
	import { returnEpisodeString, getAgeRate, getStatusInfo, parseGenres, thumb } from '$lib/utils';
	import Icon from './Icon.svelte';

	export let anime;
	export let type = 'grid'; // 'grid' | 'full-row' | 'poster'
	/** @type {number | null} */
	export let index = null;

	let imgFailed = false;
	$: status = getStatusInfo(anime?.status);
	// Карточки «Продолжить просмотр» приходят со ссылкой в плеер, подписью серии и прогрессом.
	$: link = anime?.href || `/release/${anime?.id}`;
	$: progress = Number(anime?.progress) || 0;
	$: poster = thumb(anime?.image || anime?.poster, { w: type === 'full-row' ? 256 : 320 });
	$: if (poster) imgFailed = false;
	$: epStr = returnEpisodeString(anime);
	// Своя оценка приходит под разными именами в зависимости от ручки.
	$: myVote = Number(anime?.your_vote ?? anime?.my_vote ?? 0) || 0;
	$: hasMeta = epStr !== '?' || anime?.year != null;
</script>

<a href={link} class="card {type}" style="--idx:{index}">
	<div class="poster">
		{#if poster && !imgFailed}
			<img src={poster} alt={anime.title_ru} loading="lazy" decoding="async" referrerpolicy="no-referrer" on:error={() => (imgFailed = true)} />
		{:else}
			<div class="ph"><Icon name="discover" size={40} /></div>
		{/if}
		<div class="shade"></div>
		{#if index != null}
			<span class="num">{String(index + 1).padStart(2, '0')}</span>
		{/if}
		{#if anime?.status}
			<span class="status" style="--c:{status.color}">{status.text}</span>
		{/if}
		{#if anime?.age_rating != null}
			<span class="age">{getAgeRate(anime?.age_rating)}</span>
		{/if}
		{#if myVote > 0}
			<span class="my-vote" title={`Ваша оценка: ${myVote} из 5`}>
				<Icon name="star" size={12} fill="#fff" />{myVote}
			</span>
		{:else if anime?.grade}
			<span class="grade"><Icon name="star" size={12} fill="#ffc107" />{anime.grade.toFixed(1)}</span>
		{/if}
		{#if anime?.href}
			<span class="resume"><Icon name="play" size={20} /></span>
		{/if}
		{#if progress > 0}
			<span class="bar"><i style={`width:${Math.min(100, progress)}%`}></i></span>
		{/if}
		{#if type === 'poster'}
			<div class="poster-info">
				<h3>{anime.title_ru}</h3>
				{#if hasMeta}<span class="meta">{epStr} эп.{anime.year ? ` · ${anime.year}` : ''}</span>{/if}
			</div>
		{/if}
	</div>

	{#if type !== 'poster'}
		<div class="info">
			<h3 class="title">{anime.title_ru}</h3>
			{#if anime?.badge}<span class="badge">{anime.badge}</span>{/if}
			{#if type === 'full-row'}
				<p class="alt">{anime.title_original || ''}</p>
				<p class="desc">{(anime.description || '').slice(0, 220)}</p>
			{/if}
			{#if hasMeta}
				<div class="meta">
					<span>{epStr} эп.</span>
					{#if anime.year}<span>· {anime.year}</span>{/if}
				</div>
			{/if}
			{#if type === 'full-row'}
				<div class="genres">
					{#each parseGenres(anime.genres, 4) as g}
						<span class="genre">{g}</span>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</a>

<style>
	.card {
		display: flex;
		color: inherit;
		border-radius: 16px;
		overflow: hidden;
		transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.25s ease;
	}
	/* Карточки за пределами экрана не верстаются и не рисуются. На списках
	   в сотню тайтлов это основная экономия. `auto` в intrinsic-size запоминает
	   последний размер, поэтому полоса прокрутки не скачет. */
	.card.grid {
		content-visibility: auto;
		contain-intrinsic-size: auto 300px;
	}
	.card:hover {
		transform: translateY(-6px);
	}

	.poster {
		position: relative;
		width: 100%;
		aspect-ratio: 2 / 3;
		overflow: hidden;
		background: var(--skeleton-background-color);
		border-radius: 16px;
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16);
		transition: box-shadow 0.25s ease;
	}
	.card:hover .poster {
		box-shadow: 0 12px 28px rgba(0, 0, 0, 0.32);
	}
	.poster img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.5s ease;
	}
	.card:hover .poster img {
		transform: scale(1.07);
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
		background: linear-gradient(to top, rgba(0, 0, 0, 0.75) 0%, transparent 45%);
		opacity: 0;
		transition: opacity 0.3s ease;
	}
	.card:hover .shade {
		opacity: 1;
	}

	.num {
		position: absolute;
		bottom: 6px;
		left: 10px;
		font-size: 40px;
		font-weight: 800;
		line-height: 1;
		color: rgba(255, 255, 255, 0.92);
		text-shadow: 0 2px 12px rgba(0, 0, 0, 0.6);
		font-family: var(--font-mono, 'JetBrains Mono', monospace);
		pointer-events: none;
	}

	/* Без backdrop-filter: три размытия на карточку — это сотни слоёв на
	   странице списка, и именно они роняли прокрутку. Плотного фона хватает. */
	.status,
	.age,
	.grade,
	.my-vote {
		position: absolute;
		padding: 3px 7px;
		border-radius: 7px;
		font-size: 10.5px;
		font-weight: 700;
	}
	.status {
		top: 8px;
		left: 8px;
		color: #fff;
		background: var(--c);
	}
	.age {
		top: 8px;
		right: 8px;
		color: #fff;
		background: rgba(0, 0, 0, 0.72);
	}
	.grade {
		bottom: 8px;
		right: 8px;
		display: flex;
		align-items: center;
		gap: 3px;
		color: #fff;
		background: rgba(0, 0, 0, 0.74);
	}
	/* Своя оценка важнее общей — показываем её вместо среднего балла. */
	.my-vote {
		bottom: 8px;
		right: 8px;
		display: flex;
		align-items: center;
		gap: 3px;
		color: #fff;
		background: var(--primary-color);
	}

	/* «Продолжить просмотр»: кнопка воспроизведения и полоса прогресса */
	.resume {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		color: #fff;
		opacity: 0;
		background: rgba(0, 0, 0, 0.38);
		transition: opacity 0.2s ease;
	}
	.card:hover .resume,
	.card:focus-visible .resume {
		opacity: 1;
	}
	.bar {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 4px;
		background: rgba(0, 0, 0, 0.55);
	}
	.bar i {
		display: block;
		height: 100%;
		background: var(--primary-color);
	}
	.badge {
		display: block;
		margin-top: 3px;
		font-size: 11.5px;
		font-weight: 600;
		color: var(--primary-color);
	}

	/* grid */
	.card.grid {
		flex-direction: column;
		gap: 8px;
	}
	.grid .info {
		padding: 0 2px;
	}
	.grid .title {
		font-size: 13.5px;
		font-weight: 600;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		line-height: 1.3;
	}
	.grid .meta {
		margin-top: 3px;
		font-size: 12px;
		color: var(--secondary-text-color);
	}

	/* poster (text over image) */
	.card.poster {
		flex-direction: column;
	}
	.poster-info {
		position: absolute;
		left: 10px;
		right: 10px;
		bottom: 10px;
		z-index: 2;
	}
	.poster-info h3 {
		font-size: 13px;
		font-weight: 700;
		color: #fff;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		text-shadow: 0 1px 6px rgba(0, 0, 0, 0.8);
	}
	.poster-info .meta {
		font-size: 11px;
		color: rgba(255, 255, 255, 0.8);
	}
	.card.poster .shade {
		opacity: 1;
		background: linear-gradient(to top, rgba(0, 0, 0, 0.85) 0%, transparent 55%);
	}

	/* full-row */
	.card.full-row {
		flex-direction: row;
		gap: 16px;
		padding: 14px;
		background: var(--alt-background-color);
		border: 1px solid var(--glass-border);
	}
	.full-row .poster {
		width: 130px;
		min-width: 130px;
		border-radius: 12px;
	}
	.full-row .info {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.full-row .title {
		font-size: 18px;
		font-weight: 700;
	}
	.full-row .alt {
		font-size: 13px;
		color: var(--secondary-text-color);
		margin: 2px 0 8px;
	}
	.full-row .desc {
		font-size: 13px;
		color: var(--secondary-text-color);
		line-height: 1.5;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.full-row .meta {
		margin-top: 8px;
		font-size: 13px;
		color: var(--secondary-text-color);
		display: flex;
		gap: 6px;
	}
	.genres {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 10px;
	}
	.genre {
		padding: 4px 10px;
		font-size: 11.5px;
		border-radius: 20px;
		background: var(--background-color);
		color: var(--secondary-text-color);
	}
	@media (max-width: 768px) {
		.full-row .poster {
			width: 96px;
			min-width: 96px;
		}
		.full-row .desc,
		.full-row .alt {
			display: none;
		}
		.full-row .title {
			font-size: 15px;
		}
		.num {
			font-size: 30px;
		}
	}
</style>
