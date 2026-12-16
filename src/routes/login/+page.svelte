<script>
	import { goto } from '$app/navigation';
	import { getApi, reinitApi, setApiToken } from '$lib/api';
	import { clearCatalogCache } from '$lib/catalog';
	import { userToken, notificationCount, showToast } from '$lib/stores';
	import { supabaseEnabled } from '$lib/supabase';
	import { siteSignIn } from '$lib/stores/auth';
	import Icon from '$lib/components/Icon.svelte';

	let tab = 'anixart'; // 'anixart' | 'site'
	let login = '';
	let password = '';
	let email = '';
	let sitePassword = '';
	let showPass = false;
	let loading = false;
	let errorMsg = '';

	const errs = { 2: 'Неверный логин', 3: 'Неверный пароль' };

	async function submitSite() {
		if (!email.trim() || !sitePassword) {
			errorMsg = 'Заполните все поля';
			return;
		}
		loading = true;
		errorMsg = '';
		try {
			await siteSignIn(email.trim(), sitePassword);
			clearCatalogCache();
			showToast('Вы вошли в аккаунт AniShiki', 'success');
			goto('/');
		} catch (e) {
			errorMsg = e?.message === 'Invalid login credentials' ? 'Неверный email или пароль' : e?.message || 'Не удалось войти';
		}
		loading = false;
	}

	async function submit() {
		if (!login.trim() || !password) {
			errorMsg = 'Заполните все поля';
			return;
		}
		loading = true;
		errorMsg = '';
		try {
			const res = await getApi().auth.signIn({ login: login.trim(), password });
			if (res?.code === 0 && res.profileToken) {
				const tok = {
					token: res.profileToken.token,
					id: res.profile.id,
					login: res.profile.login,
					avatar: res.profile.avatar,
					status: res.profile.status
				};
				userToken.set(tok);
				setApiToken(tok);
				reinitApi();
				clearCatalogCache();
				getApi()
					.notification?.countNotifications()
					.then((r) => notificationCount.set(r?.count ?? 0))
					.catch(() => {});
				showToast('Добро пожаловать!', 'success');
				goto('/');
			} else {
				errorMsg = errs[res?.code] || 'Не удалось войти';
			}
		} catch (e) {
			console.error(e);
			errorMsg = 'Ошибка соединения';
		}
		loading = false;
	}
</script>

<svelte:head><title>Вход — AniShiki</title></svelte:head>

<div class="auth">
	<div class="card">
		<a href="/" class="logo"><img src="/favicon.svg" alt="AniShiki" /></a>
		<h1>С возвращением</h1>
		<p class="sub">
			{tab === 'site'
				? 'Независимый аккаунт со списками, друзьями и совместным просмотром'
				: 'Синхронизация со списками, оценками и профилем Anixart'}
		</p>

		{#if supabaseEnabled}
			<div class="tabs" role="tablist">
				<button
					type="button"
					role="tab"
					aria-selected={tab === 'anixart'}
					class:active={tab === 'anixart'}
					on:click={() => { tab = 'anixart'; errorMsg = ''; }}
				>Anixart</button>
				<button
					type="button"
					role="tab"
					aria-selected={tab === 'site'}
					class:active={tab === 'site'}
					on:click={() => { tab = 'site'; errorMsg = ''; }}
				>AniShiki</button>
			</div>
		{/if}

		{#if tab === 'anixart'}
			<form on:submit|preventDefault={submit}>
				<label>
					<span>Логин или email</span>
					<input type="text" bind:value={login} autocomplete="username" placeholder="Ваш логин" />
				</label>
				<label>
					<span>Пароль</span>
					<div class="pw">
						{#if showPass}
							<input type="text" bind:value={password} autocomplete="current-password" placeholder="••••••••" />
						{:else}
							<input type="password" bind:value={password} autocomplete="current-password" placeholder="••••••••" />
						{/if}
						<button
							type="button"
							class="eye"
							on:click={() => (showPass = !showPass)}
							aria-label={showPass ? 'Скрыть пароль' : 'Показать пароль'}
						>
							<Icon name={showPass ? 'eyeOff' : 'eye'} size={18} />
						</button>
					</div>
				</label>

				{#if errorMsg}<div class="err">{errorMsg}</div>{/if}

				<button class="submit" type="submit" disabled={loading}>
					{loading ? 'Вход…' : 'Войти'}
				</button>
			</form>
		{:else}
			<form on:submit|preventDefault={submitSite}>
				<label>
					<span>Email</span>
					<input type="email" bind:value={email} autocomplete="email" placeholder="you@example.com" />
				</label>
				<label>
					<span>Пароль</span>
					<div class="pw">
						{#if showPass}
							<input type="text" bind:value={sitePassword} autocomplete="current-password" placeholder="••••••••" />
						{:else}
							<input type="password" bind:value={sitePassword} autocomplete="current-password" placeholder="••••••••" />
						{/if}
						<button
							type="button"
							class="eye"
							on:click={() => (showPass = !showPass)}
							aria-label={showPass ? 'Скрыть пароль' : 'Показать пароль'}
						>
							<Icon name={showPass ? 'eyeOff' : 'eye'} size={18} />
						</button>
					</div>
				</label>

				{#if errorMsg}<div class="err">{errorMsg}</div>{/if}

				<button class="submit" type="submit" disabled={loading}>
					{loading ? 'Вход…' : 'Войти'}
				</button>
			</form>
		{/if}

		<p class="foot">
			Нет аккаунта? <a href="/register">Зарегистрироваться</a>
		</p>
		<a class="skip" href="/">Продолжить без входа <Icon name="chevronRight" size={16} /></a>
	</div>
</div>

<style>
	.auth {
		min-height: 100vh;
		min-height: 100dvh;
		display: grid;
		place-items: center;
		padding: 24px 16px;
		background:
			radial-gradient(ellipse at top, color-mix(in srgb, var(--primary-color) 18%, transparent), transparent 60%),
			var(--background-color);
	}
	.card {
		width: 100%;
		max-width: 420px;
		padding: 36px 30px;
		border-radius: 24px;
		text-align: center;
		background: var(--surface-popover);
		border: 1px solid var(--glass-border);
		box-shadow: var(--shadow-pop);
		animation: fadeInUp 0.36s ease backwards;
	}
	.logo {
		width: 60px;
		height: 60px;
		border-radius: 18px;
		overflow: hidden;
		display: grid;
		place-items: center;
		margin: 0 auto 18px;
		box-shadow: 0 8px 24px var(--primary-glow);
	}
	.logo img {
		width: 100%;
		height: 100%;
	}
	h1 {
		font-size: 26px;
		font-weight: 800;
	}
	.sub {
		color: var(--secondary-text-color);
		font-size: 13.5px;
		line-height: 1.45;
		margin: 8px 0 20px;
	}
	.tabs {
		display: flex;
		gap: 6px;
		padding: 4px;
		margin-bottom: 22px;
		background: var(--alt-background-color);
		border: 1px solid var(--glass-border);
		border-radius: 12px;
	}
	.tabs button {
		flex: 1;
		padding: 9px;
		border: none;
		background: transparent;
		color: var(--secondary-text-color);
		border-radius: 9px;
		cursor: pointer;
		font-size: 13.5px;
		font-weight: 600;
		transition: background 0.16s ease, color 0.16s ease;
	}
	.tabs button:hover:not(.active) {
		color: var(--text-color);
	}
	.tabs button.active {
		background: var(--primary-color);
		color: #fff;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 16px;
		text-align: left;
	}
	label span {
		display: block;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary-text-color);
		margin-bottom: 6px;
	}
	.pw {
		position: relative;
		display: flex;
		align-items: center;
	}
	input {
		width: 100%;
		padding: 13px 16px;
		border-radius: 12px;
		border: 1px solid var(--glass-border);
		background: var(--background-color);
		color: var(--text-color);
		font-size: 16px;
		outline: none;
		transition: border-color 0.2s ease;
	}
	.pw input {
		padding-right: 46px;
	}
	input:focus {
		border-color: var(--primary-color);
	}
	.eye {
		position: absolute;
		right: 6px;
		width: 36px;
		height: 36px;
		display: grid;
		place-items: center;
		border: none;
		border-radius: 9px;
		background: transparent;
		color: var(--secondary-text-color);
		cursor: pointer;
		transition: color 0.15s ease, background 0.15s ease;
	}
	.eye:hover {
		color: var(--text-color);
		background: var(--control-surface);
	}
	.err {
		color: #fff;
		background: var(--danger-color);
		padding: 10px 14px;
		border-radius: 10px;
		font-size: 13px;
	}
	.submit {
		padding: 14px;
		border: none;
		border-radius: 12px;
		background: var(--primary-color);
		color: #fff;
		font-weight: 700;
		font-size: 15px;
		cursor: pointer;
		box-shadow: 0 8px 24px var(--primary-glow);
		transition: filter 0.16s ease, transform 0.12s ease;
	}
	.submit:hover:not(:disabled) {
		filter: brightness(1.07);
	}
	.submit:active:not(:disabled) {
		transform: scale(0.99);
	}
	.submit:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.foot {
		margin-top: 22px;
		font-size: 14px;
		color: var(--secondary-text-color);
	}
	.foot a {
		color: var(--primary-color);
		font-weight: 600;
	}
	.skip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 14px;
		font-size: 13.5px;
		font-weight: 500;
		color: var(--secondary-text-color);
		transition: color 0.15s ease;
	}
	.skip:hover {
		color: var(--text-color);
	}
	@media (max-width: 480px) {
		.card {
			padding: 28px 20px;
		}
	}
</style>
