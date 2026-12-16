<script>
	import { onMount, onDestroy } from 'svelte';
	import { returnEpisodeString, getStatusInfo, parseGenres, getNumericWord, thumb } from '$lib/utils';
	import Icon from './Icon.svelte';

	export let items = [];
	export let interval = 7000;

	let active = 0;
	let timer;
	let hovered = false;

	$: if (items.length && active >= items.length) active = 0;
	$: featured = items[active];
	$: epStr = returnEpisodeString(featured);
	$: epLabel = (() => {
		if (epStr === '?') return '';
		const n = Number(epStr);
		return Number.isFinite(n) ? `${n} ${getNumericWord(n, ['эпизод', 'эпизода', 'эпизодов'])}` : `${epStr} эп.`;
	})();

	function go(i) {
		if (!items.length) return;
		active = (i + items.length) % items.length;
		restart();
	}
	function restart() {
		clearInterval(timer);
		if (items.length > 1 && !hovered) {
			timer = setInterval(() => {
				if (typeof document !== 'undefined' && document.hidden) return;
				active = (active + 1) % items.length;
			}, interval);
		}
	}
	function onEnter() {
		hovered = true;
		clearInterval(timer);
	}
	function onLeave() {
		hovered = false;
		restart();
	}
	onMount(restart);
	onDestroy(() => clearInterval(timer));
</script>

{#if featured}
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<section class="hero" on:pointerenter={onEnter} on:pointerleave={onLeave}>
		{#each items as it, i}
			{#if it.image || it.poster}
				<img
					class="bg"
					class:show={i === active}
					src={thumb(it.image || it.poster, { w: 1280 })}
					alt=""
					referrerpolicy="no-referrer"
					decoding="async"
					loading={i === 0 ? 'eager' : 'lazy'}
					fetchpriority={i === 0 ? 'high' : 'auto'}
				/>
			{/if}
		{/each}
		<div class="grad"></div>
		<!-- Настоящее размытие по периметру: слой ничего не рисует сам, он
		     расфокусирует то, что под ним, и непрозрачен только у краёв. -->
		<div class="edge-blur"></div>

		<div class="content">
			<span class="eyebrow">★ В центре внимания</span>
			<h1>{featured.title_ru}</h1>
			{#if featured.title_original}<p class="orig">{featured.title_original}</p>{/if}
			<div class="meta">
				{#if featured.grade}<span class="g"><Icon name="star" size={14} fill="var(--star-color)" />{featured.grade.toFixed(1)}</span>{/if}
				{#if featured.year}<span>{featured.year}</span>{/if}
				{#if epLabel}<span>{epLabel}</span>{/if}
				{#if featured.status}<span class="st" style="--c:{getStatusInfo(featured.status).color}">{getStatusInfo(featured.status).text}</span>{/if}
			</div>
			{#if featured.description}
				<p class="desc">{featured.description}</p>
			{/if}
			<div class="genres">
				{#each parseGenres(featured.genres, 4) as g}
					<a class="gchip" href={`/search?genre=${encodeURIComponent(g)}`}>{g}</a>
				{/each}
			</div>
			<div class="cta">
				<a class="btn primary" href={`/player/${featured.id}`}><Icon name="play" size={20} />Смотреть</a>
				<a class="btn ghost" href={`/release/${featured.id}`}><Icon name="discover" size={18} />Подробнее</a>
			</div>
		</div>

		{#if items.length > 1}
			<div class="dots">
				{#each items as _, i}
					<button class:on={i === active} on:click={() => go(i)} aria-label={`Слайд ${i + 1}`}></button>
				{/each}
			</div>
		{/if}
	</section>
{/if}

<style>
	.hero {
		position: relative;
		/* Контент кладём в поток и прижимаем вниз: при абсолютном
		   позиционировании длинный заголовок вылезал за верх и обрезался. */
		display: flex;
		align-items: flex-end;
		min-height: clamp(380px, 56vh, 560px);
		/* overflow нужен и для скругления, и чтобы обрезать увеличенную
		   картинку неактивного слайда. */
		overflow: hidden;
		margin-bottom: 34px;
		isolation: isolate;
		--fade: 64px;
		--fade-bottom: 150px;
	}
	.bg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 20%;
		opacity: 0;
		transform: scale(1.08);
		transition: opacity 1.1s ease, transform 7s ease;
		z-index: -2;
	}
	.bg.show {
		opacity: 1;
		transform: scale(1);
	}
	/* Картинка растворяется у нижнего края. Раньше она обрывалась ровной
	   горизонтальной линией — ниже начинался чистый фон страницы, и стык
	   читался как шов. */
	.bg {
		-webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 82%, transparent 100%);
		mask-image: linear-gradient(to bottom, #000 0%, #000 82%, transparent 100%);
	}
	/* Затемнение под текст. Раньше горизонтальный градиент уходил в полностью
	   непрозрачный фон, встречался с вертикальным, и на их стыке читалась
	   кривая диагональная граница. Теперь горизонтальный до конца не
	   доводится — плотность добирает только вертикальный, и граница внизу
	   остаётся ровной по всей ширине. Цвета через фон темы, а не жёстко. */
	.grad {
		position: absolute;
		inset: 0;
		z-index: -1;
		background:
			linear-gradient(
				to top,
				var(--background-color) 0%,
				color-mix(in srgb, var(--background-color) 84%, transparent) 22%,
				color-mix(in srgb, var(--background-color) 42%, transparent) 48%,
				transparent 72%
			),
			linear-gradient(
				to right,
				color-mix(in srgb, var(--background-color) 94%, transparent) 0%,
				color-mix(in srgb, var(--background-color) 76%, transparent) 38%,
				color-mix(in srgb, var(--background-color) 32%, transparent) 62%,
				transparent 82%
			);
	}
	.content {
		position: relative;
		width: 100%;
		max-width: 660px;
		padding: 40px;
		animation: fadeInUp 0.55s ease backwards;
	}
	.eyebrow {
		display: inline-block;
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 1.5px;
		color: var(--primary-color);
		margin-bottom: 12px;
	}
	h1 {
		font-size: clamp(26px, 3.4vw, 46px);
		font-weight: 800;
		line-height: 1.08;
		letter-spacing: -1px;
		text-shadow: 0 4px 28px rgba(0, 0, 0, 0.45);
		/* Три строки — предел: дальше заголовок съедает весь блок. */
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	:global(.light-theme) h1 {
		text-shadow: none;
	}
	.orig {
		font-size: 15px;
		color: var(--secondary-text-color);
		margin-top: 8px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 14px;
		margin: 14px 0;
		font-size: 14px;
		font-weight: 600;
		color: var(--text-color);
	}
	.meta .g {
		display: flex;
		align-items: center;
		gap: 4px;
		color: var(--star-color);
	}
	.meta .st {
		padding: 3px 10px;
		border-radius: 8px;
		color: #fff;
		background: var(--c);
		font-size: 12px;
	}
	.desc {
		font-size: 14.5px;
		line-height: 1.6;
		color: var(--secondary-text-color);
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
		max-width: 560px;
	}
	.genres {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 14px 0 20px;
	}
	.genres .gchip {
		padding: 5px 12px;
		font-size: 12px;
		font-weight: 600;
		border-radius: 20px;
		color: var(--text-color);
		background: var(--glass-bg);
		backdrop-filter: blur(10px);
		border: 1px solid var(--glass-border);
		transition: border-color 0.18s ease, background 0.18s ease, color 0.18s ease;
	}
	.genres .gchip:hover {
		border-color: var(--primary-color);
		background: var(--primary-color);
		color: #fff;
	}
	.cta {
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
	}
	.btn {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 13px 26px;
		border-radius: 14px;
		font-weight: 700;
		font-size: 15px;
		transition: transform 0.18s ease, box-shadow 0.2s ease, background 0.2s ease;
	}
	.btn:hover {
		transform: translateY(-2px);
	}
	.btn.primary {
		color: #fff;
		background: var(--primary-color);
		box-shadow: 0 8px 24px var(--primary-glow);
	}
	.btn.ghost {
		color: var(--text-color);
		background: var(--glass-bg);
		backdrop-filter: blur(12px);
		border: 1px solid var(--glass-border);
	}
	.dots {
		position: absolute;
		right: 28px;
		bottom: 28px;
		display: flex;
		gap: 8px;
	}
	.dots button {
		width: 28px;
		height: 5px;
		border: none;
		border-radius: 4px;
		background: color-mix(in srgb, var(--text-color) 28%, transparent);
		cursor: pointer;
		transition: background 0.3s ease, width 0.3s ease;
	}
	.dots button:hover:not(.on) {
		background: color-mix(in srgb, var(--text-color) 52%, transparent);
	}
	.dots button.on {
		width: 40px;
		background: var(--primary-color);
	}
	/* Невысокие окна: описание уходит первым — кнопки важнее. */
	@media (max-height: 720px) and (min-width: 769px) {
		.desc {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
		.content {
			padding: 32px;
		}
	}
	/* В широком окне гасим и боковые края: карточка перестаёт быть резким
	   прямоугольником и мягко уходит в страницу со всех сторон. */
	@media (min-width: 769px) {
		.hero {
			border-radius: 26px;
		}
		.bg {
			/* Затухание полосой фиксированной ширины вдоль каждого края, а не
			   радиальным градиентом. У радиального шкала привязана к углу, и на
			   середину верхней кромки приходилось лишь 60% шкалы — там альфа была
			   ещё 0.75, поэтому сверху читалась ровная резкая линия, а «размытыми»
			   углы не выглядели. Две маски пересекаются: по горизонтали и по
			   вертикали. В углу гаснут обе сразу — там спад самый мягкий. */
			-webkit-mask-image:
				linear-gradient(to right, rgba(0, 0, 0, 0.5) 0, #000 var(--fade), #000 calc(100% - var(--fade)), rgba(0, 0, 0, 0.5) 100%),
				linear-gradient(to bottom, rgba(0, 0, 0, 0.5) 0, #000 var(--fade), #000 calc(100% - var(--fade-bottom)), transparent 100%);
			mask-image:
				linear-gradient(to right, rgba(0, 0, 0, 0.5) 0, #000 var(--fade), #000 calc(100% - var(--fade)), rgba(0, 0, 0, 0.5) 100%),
				linear-gradient(to bottom, rgba(0, 0, 0, 0.5) 0, #000 var(--fade), #000 calc(100% - var(--fade-bottom)), transparent 100%);
			-webkit-mask-composite: source-in;
			mask-composite: intersect;
		}
		.edge-blur {
			position: absolute;
			inset: 0;
			z-index: -1;
			pointer-events: none;
			backdrop-filter: blur(22px);
			-webkit-backdrop-filter: blur(22px);
			/* Обратная маска к картинке: объединение четырёх полос, по одной на
			   край. Непрозрачна ровно там, где картинка гаснет, — расфокус ложится
			   на кромку и полностью отсутствует в середине. */
			-webkit-mask-image:
				linear-gradient(to right, #000 0, transparent var(--fade)),
				linear-gradient(to left, #000 0, transparent var(--fade)),
				linear-gradient(to bottom, #000 0, transparent var(--fade)),
				linear-gradient(to top, #000 0, transparent var(--fade-bottom));
			mask-image:
				linear-gradient(to right, #000 0, transparent var(--fade)),
				linear-gradient(to left, #000 0, transparent var(--fade)),
				linear-gradient(to bottom, #000 0, transparent var(--fade)),
				linear-gradient(to top, #000 0, transparent var(--fade-bottom));
			-webkit-mask-composite: source-over;
			mask-composite: add;
		}
	}

	@media (max-width: 768px) {
		.hero {
			min-height: 440px;
			margin: 0 -12px 18px;
		}
		/* На узком экране текст занимает почти всю ширину блока, поэтому
		   боковой градиент бесполезен — он гасит только левый край, а строки
		   идут до правого. Затемнение здесь целиком вертикальное и заметно
		   плотнее: на светлом кадре описание и оригинальное название иначе
		   просто не читались. */
		.grad {
			background: linear-gradient(
				to top,
				var(--background-color) 0%,
				color-mix(in srgb, var(--background-color) 96%, transparent) 28%,
				color-mix(in srgb, var(--background-color) 82%, transparent) 56%,
				color-mix(in srgb, var(--background-color) 42%, transparent) 78%,
				transparent 98%
			);
		}
		.content {
			padding: 24px 18px 28px;
		}
		h1 {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
		.desc {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
		/* Жанры в одну строку: четвёртый чип переносился на вторую и растягивал
		   блок почти на сотню пикселей ради одного слова. */
		.genres {
			margin: 12px 0 16px;
			flex-wrap: nowrap;
			overflow: hidden;
		}
		.genres .gchip {
			flex: none;
			white-space: nowrap;
		}
		/* Четвёртый чип на 375px не помещается и обрезался посреди слова.
		   Прячем его целиком, а маска справа страхует от длинных названий. */
		.genres .gchip:nth-child(n + 4) {
			display: none;
		}
		.genres {
			-webkit-mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent 100%);
			mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent 100%);
		}
		.cta {
			flex-wrap: nowrap;
		}
		.btn {
			padding: 12px 20px;
			font-size: 14.5px;
		}
		.dots {
			right: 18px;
			bottom: 16px;
		}
	}
</style>
