<script>
	import { goto } from '$app/navigation';
	import Icon from '$lib/components/Icon.svelte';
	import { clearCatalogCache } from '$lib/catalog';
	import { supabaseEnabled } from '$lib/supabase';
	import { siteSignUp } from '$lib/stores/auth';
	import { showToast } from '$lib/stores';

	let username = '';
	let email = '';
	let password = '';
	let passwordConfirm = '';
	let showPass = false;
	let loading = false;
	let errorMsg = '';
	let done = false;

	async function submit() {
		if (!username.trim() || !email.trim() || !password) {
			errorMsg = 'Заполните все поля';
			return;
		}
		if (password.length < 6) {
			errorMsg = 'Пароль не короче 6 символов';
			return;
		}
		if (password !== passwordConfirm) {
			errorMsg = 'Пароли не совпадают';
			return;
		}
		loading = true;
		errorMsg = '';
		try {
			const data = await siteSignUp(email.trim(), password, username.trim());
			if (data.session) {
				clearCatalogCache();
				showToast('Аккаунт создан, добро пожаловать!', 'success');
				goto('/');
			} else {
				// включено подтверждение email
				done = true;
			}
		} catch (e) {
			const m = e?.message || '';
			errorMsg = /already registered/i.test(m)
				? 'Этот email уже зарегистрирован'
				: m || 'Не удалось зарегистрироваться';
		}
		loading = false;
	}
</script>

<svelte:head><title>Регистрация — AniShiki</title></svelte:head>

<div class="auth">
	<div class="card">
		<a href="/" class="logo"><img src="/favicon.svg" alt="AniShiki" /></a>

		{#if supabaseEnabled}
			<h1>Регистрация</h1>
			<p class="sub">Списки, оценки, история, коллекции, друзья и совместный просмотр без привязки к Anixart</p>

			{#if done}
				<div class="note">
					<Icon name="check" size={20} />
					<p>Мы отправили письмо для подтверждения на <b>{email}</b>. Перейдите по ссылке из письма и войдите.</p>
				</div>
				<a class="submit" href="/login">Перейти ко входу</a>
			{:else}
				<form on:submit|preventDefault={submit}>
					<label>
						<span>Имя пользователя</span>
						<input type="text" bind:value={username} autocomplete="username" maxlength="32" placeholder="Придумайте ник" />
					</label>
					<label>
						<span>Email</span>
						<input type="email" bind:value={email} autocomplete="email" placeholder="you@example.com" />
					</label>
					<label>
						<span>Пароль</span>
						<div class="pw">
							{#if showPass}
								<input type="text" bind:value={password} autocomplete="new-password" placeholder="Минимум 6 символов" />
							{:else}
								<input type="password" bind:value={password} autocomplete="new-password" placeholder="Минимум 6 символов" />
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
					<label>
						<span>Повторите пароль</span>
						{#if showPass}
							<input type="text" bind:value={passwordConfirm} autocomplete="new-password" placeholder="Ещё раз пароль" />
						{:else}
							<input type="password" bind:value={passwordConfirm} autocomplete="new-password" placeholder="Ещё раз пароль" />
						{/if}
					</label>

					{#if errorMsg}<div class="err">{errorMsg}</div>{/if}

					<button class="submit btn" type="submit" disabled={loading}>
						{loading ? 'Создаём…' : 'Создать аккаунт'}
					</button>
				</form>
			{/if}
		{:else}
			<h1>Регистрация</h1>
			<p class="sub">Создать новый аккаунт можно в официальном приложении Anixart</p>

			<div class="note">
				<Icon name="discover" size={20} />
				<p>
					Регистрация через неофициальный API недоступна — сервер Anixart не выдаёт код подтверждения
					сторонним клиентам. Зарегистрируйтесь в официальном приложении, затем войдите здесь теми же
					данными — все функции (закладки, история, оценки, друзья) будут доступны.
				</p>
			</div>

			<div class="links">
				<a class="ext" href="https://play.google.com/store/apps/details?id=com.swiftsoft.anixartd" target="_blank" rel="noopener">
					Google Play <Icon name="chevronRight" size={16} />
				</a>
				<a class="ext" href="https://anixart.tv" target="_blank" rel="noopener">
					anixart.tv <Icon name="chevronRight" size={16} />
				</a>
			</div>
		{/if}

		{#if !done}
			<p class="foot">
				Уже есть аккаунт AniShiki или Anixart? <a href="/login">Войти</a>
			</p>
		{/if}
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
		max-width: 440px;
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
		margin: 8px 0 22px;
	}
	.note {
		display: flex;
		gap: 12px;
		text-align: left;
		padding: 16px;
		border-radius: 14px;
		background: var(--background-color);
		border: 1px solid var(--glass-border);
		margin-bottom: 20px;
	}
	.note :global(svg) {
		flex-shrink: 0;
		color: var(--info-color);
		margin-top: 2px;
	}
	.note p {
		font-size: 13px;
		line-height: 1.55;
		color: var(--secondary-text-color);
	}
	.links {
		display: flex;
		gap: 10px;
		margin-bottom: 20px;
	}
	.ext {
		flex: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		padding: 12px;
		border-radius: 12px;
		border: 1px solid var(--glass-border);
		background: var(--elevated-color);
		color: var(--text-color);
		font-weight: 600;
		font-size: 14px;
	}
	.ext:hover {
		border-color: var(--primary-color);
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 14px;
		text-align: left;
		margin-bottom: 4px;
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
	.btn {
		width: 100%;
		border: none;
		cursor: pointer;
	}
	.btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.submit {
		display: block;
		padding: 14px;
		border-radius: 12px;
		background: var(--primary-color);
		color: #fff;
		font-weight: 700;
		font-size: 15px;
		box-shadow: 0 8px 24px var(--primary-glow);
		transition: filter 0.16s ease, transform 0.12s ease;
	}
	.submit:hover:not(:disabled) {
		filter: brightness(1.07);
	}
	.submit:active:not(:disabled) {
		transform: scale(0.99);
	}
	.foot {
		margin-top: 20px;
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
