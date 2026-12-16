<script>
	import { mobileMenuOpen, userToken, notificationCount } from '$lib/stores';
	import { siteSession, siteProfile } from '$lib/stores/auth';
	import { page } from '$app/stores';
	import { slide, fade } from 'svelte/transition';
	import Icon from './Icon.svelte';

	$: open = $mobileMenuOpen;
	$: utoken = $userToken;
	$: site = $siteSession;
	$: nCount = $notificationCount;
	$: path = $page.url.pathname;

	const items = [
		{ href: '/', label: 'Главная', icon: 'home', exact: true },
		{ href: '/discover', label: 'Обзор', icon: 'discover' },
		{ href: '/search', label: 'Поиск', icon: 'search' },
		{ href: '/schedule', label: 'Расписание', icon: 'schedule' },
		{ href: '/collections', label: 'Коллекции', icon: 'collection' },
		{ href: '/random', label: 'Случайное', icon: 'random' },
		{ href: '/bookmarks', label: 'Закладки', icon: 'bookmark', auth: true, site: true },
		{ href: '/history', label: 'История', icon: 'history', auth: true, site: true },
		{ href: '/friends', label: 'Друзья', icon: 'friends', auth: true, site: true },
		{ href: '/notifications', label: 'События', icon: 'notification', auth: true, site: true, badge: true },
		{ href: '/settings', label: 'Настройки', icon: 'settings' }
	];
	$: ok = (item) => !item.auth || utoken || (item.site && site);
	const close = () => mobileMenuOpen.set(false);
	function isActive(item) {
		return item.exact ? path === item.href : path.startsWith(item.href);
	}
	function onKey(e) {
		if (open && e.key === 'Escape') close();
	}
</script>

<svelte:window on:keydown={onKey} />

{#if open}
	<div class="backdrop" on:click={close} role="presentation" transition:fade={{ duration: 180 }}></div>
	<nav class="drawer" aria-label="Меню" transition:slide={{ axis: 'x', duration: 240 }}>
		<div class="head">
			<span class="logo">
				AniShiki<img class="mark" src="/favicon.svg" alt="" width="32" height="32" />
			</span>
			<button class="close" on:click={close} aria-label="Закрыть"><Icon name="close" /></button>
		</div>

		{#if utoken}
			<a href={`/profile/${utoken.id}`} class="user" on:click={close}>
				{#if utoken.avatar}
					<img src={utoken.avatar} alt="" referrerpolicy="no-referrer" />
				{:else}
					<span class="ph"><Icon name="user" /></span>
				{/if}
				<div class="who">
					<span class="name">{utoken.login}</span>
					<span class="kind">Anixart</span>
				</div>
			</a>
		{:else if site}
			<a href={`/u/${site.user.id}`} class="user" on:click={close}>
				{#if $siteProfile?.avatar_url}
					<img src={$siteProfile.avatar_url} alt="" referrerpolicy="no-referrer" />
				{:else}
					<span class="ph"><Icon name="user" /></span>
				{/if}
				<div class="who">
					<span class="name">{$siteProfile?.username || 'Профиль'}</span>
					<span class="kind">AniShiki</span>
				</div>
			</a>
		{:else}
			<a href="/login" class="login" on:click={close}>Войти в аккаунт</a>
		{/if}

		<div class="list">
			{#each items as item}
				{#if ok(item)}
					<a href={item.href} class="row" class:active={isActive(item)} on:click={close}>
						<Icon name={item.icon} size={22} />
						<span class="rlabel">{item.label}</span>
						{#if item.badge && nCount > 0}
							<span class="rbadge">{nCount > 99 ? '99+' : nCount}</span>
						{/if}
					</a>
				{/if}
			{/each}
		</div>

		<!-- Подвал занимает пустоту под списком: раньше там была голая чернота. -->
		<div class="foot">
			<img class="fmark" src="/favicon.svg" alt="" width="34" height="34" />
			<div class="ftext">
				<b>AniShiki</b>
				<span>Неофициальный клиент Anixart</span>
			</div>
		</div>
	</nav>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.55);
		z-index: 1000;
	}
	.drawer {
		position: fixed;
		top: 0;
		left: 0;
		width: 290px;
		max-width: 82vw;
		height: 100%;
		background: var(--alt-background-color);
		z-index: 1001;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		border-right: 1px solid var(--glass-border);
		/* Без верхнего отступа шапка меню уезжает под статус-бар и читается
		   как размытая полоса. Снизу — индикатор «домой». */
		padding-top: var(--safe-top, 0px);
		padding-bottom: var(--safe-bottom, 0px);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 18px 16px;
	}
	.logo {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 22px;
		font-weight: 800;
	}
	/* Значок вместо «β» — в полную высоту строки, а не приписка сверху. */
	.logo .mark {
		width: 1.5em;
		height: 1.5em;
		flex-shrink: 0;
	}
	.close {
		width: 38px;
		height: 38px;
		border: none;
		background: transparent;
		color: var(--text-color);
		border-radius: 50%;
		display: grid;
		place-items: center;
	}
	.user,
	.login {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 14px 16px;
		margin: 0 12px 8px;
		border-radius: 14px;
		background: var(--background-color);
	}
	.login {
		justify-content: center;
		background: var(--primary-color);
		color: #fff;
		font-weight: 600;
	}
	.user img,
	.user .ph {
		width: 46px;
		height: 46px;
		border-radius: 50%;
		object-fit: cover;
		display: grid;
		place-items: center;
		color: var(--secondary-text-color);
	}
	.who {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.name {
		font-weight: 700;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.kind {
		font-size: 11.5px;
		color: var(--third-text-color);
	}
	.list {
		padding: 6px 12px 16px;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 13px 14px;
		border-radius: 12px;
		color: var(--text-color);
	}
	.rlabel {
		flex: 1;
	}
	.rbadge {
		min-width: 20px;
		height: 20px;
		padding: 0 6px;
		display: grid;
		place-items: center;
		border-radius: 10px;
		background: var(--primary-color);
		color: #fff;
		font-size: 11px;
		font-weight: 700;
	}
	.row:active {
		background: var(--background-color);
	}
	.row.active {
		color: var(--primary-color);
		background: color-mix(in srgb, var(--primary-color) 12%, transparent);
	}

	.foot {
		margin-top: auto;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 16px;
		border-top: 1px solid var(--glass-border);
	}
	.fmark {
		width: 34px;
		height: 34px;
		flex-shrink: 0;
		opacity: 0.9;
	}
	.ftext {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.ftext b {
		font-size: 14px;
		font-weight: 700;
	}
	.ftext span {
		font-size: 11.5px;
		line-height: 1.35;
		color: var(--third-text-color);
	}
</style>
