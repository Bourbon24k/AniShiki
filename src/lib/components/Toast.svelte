<script>
	import { toast } from '$lib/stores';
	import { fly } from 'svelte/transition';
	import Icon from './Icon.svelte';

	$: t = $toast;
	$: iconName = t?.type === 'success' ? 'check' : t?.type === 'error' ? 'alert' : 'notification';
</script>

{#if t}
	{#key t.id}
		<div class="toast {t.type}" role="status" aria-live="polite" transition:fly={{ y: 20, duration: 220 }}>
			<span class="ic"><Icon name={iconName} size={17} /></span>
			<span>{t.message}</span>
		</div>
	{/key}
{/if}

<style>
	/* Центрируем через inset-inline + margin: auto вместо transform: translateX(-50%),
	   иначе transition:fly перезаписывает transform и тост прыгает вправо при появлении. */
	.toast {
		position: fixed;
		inset-inline: 16px;
		margin-inline: auto;
		width: fit-content;
		max-width: min(460px, calc(100vw - 32px));
		bottom: 24px;
		z-index: 5000;
		display: inline-flex;
		align-items: center;
		gap: 9px;
		padding: 11px 16px;
		border-radius: 14px;
		font-size: 13.5px;
		font-weight: 600;
		line-height: 1.35;
		color: #fff;
		background: var(--elevated-color);
		border: 1px solid rgba(255, 255, 255, 0.14);
		box-shadow: var(--shadow-pop);
		pointer-events: none;
	}
	.ic {
		display: grid;
		place-items: center;
		flex-shrink: 0;
	}
	.toast.success {
		background: var(--watching-color);
	}
	.toast.error {
		background: var(--danger-color);
	}
	.toast.info {
		background: var(--info-color);
	}
	@media (max-width: 768px) {
		.toast {
			bottom: calc(var(--nav-height) + 18px + var(--safe-bottom, 0px));
		}
	}
</style>
