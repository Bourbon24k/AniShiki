<script>
	import { siteSession } from '$lib/stores/auth';
	import { showToast } from '$lib/stores';
	import { listComments, addComment, deleteComment } from '$lib/sitedata';
	import Icon from './Icon.svelte';

	export let releaseId;
	export let release = null;

	let items = [];
	let text = '';
	let loading = true;
	let sending = false;
	let replyTo = null;
	let loadedId = null;

	$: me = $siteSession?.user?.id;
	$: if (releaseId && releaseId !== loadedId) {
		loadedId = releaseId;
		replyTo = null;
		text = '';
		load(releaseId);
	}

	async function load(targetId = releaseId) {
		loading = true;
		try {
			const data = await listComments(targetId);
			if (targetId !== releaseId) return;
			items = data;
		} catch (e) {
			console.error('site comments', e);
			if (targetId === releaseId) items = [];
		} finally {
			if (targetId === releaseId) loading = false;
		}
	}

	async function send() {
		const t = text.trim();
		if (!t) return;
		sending = true;
		try {
			await addComment(releaseId, t, { replyToUserId: replyTo?.user_id, release });
			text = '';
			replyTo = null;
			await load();
		} catch {
			showToast('Не удалось отправить', 'error');
		}
		sending = false;
	}

	async function remove(c) {
		try {
			await deleteComment(c.id);
			items = items.filter((x) => x.id !== c.id);
		} catch {
			showToast('Ошибка', 'error');
		}
	}

	function fmt(ts) {
		const d = new Date(ts);
		return d.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
	}

	function startReply(comment) {
		if (!me) return showToast('Войдите в аккаунт AniShiki', 'error');
		replyTo = comment;
		text = `${comment.author?.username ? `${comment.author.username}, ` : ''}`;
		document.getElementById('site-comment-input')?.focus();
	}
</script>

<section class="sc">
	<h2>Обсуждение AniShiki {#if items.length}<span class="cnt">{items.length}</span>{/if}</h2>

	{#if replyTo}
		<div class="reply-hint">
			Ответ для {replyTo.author?.username || 'пользователя'}
			<button on:click={() => { replyTo = null; text = ''; }} aria-label="Отменить ответ">×</button>
		</div>
	{/if}
	<div class="composer">
		<textarea
			id="site-comment-input"
			bind:value={text}
			rows="2"
			maxlength="2000"
			disabled={!me}
			placeholder={me ? 'Поделитесь мнением…' : 'Войдите в аккаунт AniShiki, чтобы комментировать'}
		></textarea>
		<button class="send" on:click={send} disabled={!me || sending || !text.trim()}>
			<Icon name="chevronRight" size={18} />
		</button>
	</div>

	{#if loading}
		<p class="muted">Загрузка…</p>
	{:else if !items.length}
		<p class="muted">Пока нет комментариев — будьте первым.</p>
	{:else}
		<div class="list">
			{#each items as c (c.id)}
				<div class="c">
					<a class="av" href={`/u/${c.user_id}`}>
						{#if c.author?.avatar_url}
							<img src={c.author.avatar_url} alt="" referrerpolicy="no-referrer" />
						{:else}
							<Icon name="user" size={18} />
						{/if}
					</a>
					<div class="body">
						<div class="meta">
							<a class="name" href={`/u/${c.user_id}`}>{c.author?.username || 'Пользователь'}</a>
							<span class="time">{fmt(c.created_at)}</span>
							{#if c.user_id === me}
								<button class="del" on:click={() => remove(c)} aria-label="Удалить">
									<Icon name="close" size={14} />
								</button>
							{/if}
						</div>
						<p class="text">{c.text}</p>
						{#if c.user_id !== me}
							<button class="reply" on:click={() => startReply(c)}>Ответить</button>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</section>

<style>
	.sc {
		margin-top: 8px;
	}
	h2 {
		font-size: 20px;
		font-weight: 700;
		margin-bottom: 16px;
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.cnt {
		font-size: 12px;
		padding: 2px 9px;
		border-radius: 9px;
		background: var(--primary-color);
		color: #fff;
	}
	.composer {
		display: flex;
		gap: 10px;
		align-items: flex-end;
		margin-bottom: 22px;
	}
	.reply-hint {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 11px;
		margin-bottom: 8px;
		border-radius: 10px;
		background: color-mix(in srgb, var(--primary-color) 12%, transparent);
		font-size: 13px;
		color: var(--secondary-text-color);
	}
	.reply-hint button, .reply {
		border: 0;
		background: transparent;
		color: var(--primary-color);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	textarea {
		flex: 1;
		resize: vertical;
		min-height: 46px;
		padding: 12px 14px;
		border-radius: 12px;
		border: 1px solid var(--glass-border);
		background: var(--alt-background-color);
		color: var(--text-color);
		font-size: 14px;
		font-family: inherit;
		outline: none;
	}
	textarea:focus {
		border-color: var(--primary-color);
	}
	.send {
		width: 46px;
		height: 46px;
		min-width: 46px;
		border: none;
		border-radius: 12px;
		background: var(--primary-color);
		color: #fff;
		cursor: pointer;
		display: grid;
		place-items: center;
	}
	.send:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.c {
		display: flex;
		gap: 12px;
	}
	.av {
		width: 40px;
		height: 40px;
		min-width: 40px;
		border-radius: 50%;
		overflow: hidden;
		display: grid;
		place-items: center;
		background: var(--elevated-color);
		color: var(--third-text-color);
	}
	.av img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.body {
		flex: 1;
		min-width: 0;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 3px;
	}
	.name {
		font-weight: 700;
		font-size: 14px;
	}
	.time {
		font-size: 12px;
		color: var(--third-text-color);
	}
	.del {
		margin-left: auto;
		border: none;
		background: transparent;
		color: var(--third-text-color);
		cursor: pointer;
		padding: 2px;
		border-radius: 6px;
	}
	.del:hover {
		color: var(--dropped-color);
	}
	.text {
		font-size: 14px;
		line-height: 1.5;
		color: var(--secondary-text-color);
		white-space: pre-wrap;
		word-break: break-word;
	}
	.reply {
		margin-top: 6px;
		padding: 0;
		font-size: 12px;
	}
</style>
