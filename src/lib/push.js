import { browser } from '$app/environment';
import { writable, get } from 'svelte/store';
import { userToken } from './stores';
import { siteSession, authReady } from './stores/auth';

export const pushState = writable('loading');
export const pushError = writable('');
let publicKey = null;
let activeOwner = null;
let queue = Promise.resolve();
const OWNER_KEY = 'web_push_owner';

function account() {
	const anix = get(userToken);
	const site = get(siteSession);
	if (anix) {
		const token = anix.token || anix;
		const id = anix.id ?? (typeof token === 'string' ? token.slice(0, 12) : '');
		if (token && id) return { owner: `anixart:${id}`, type: 'anixart', token };
	}
	if (site) return { owner: `site:${site.user.id}`, type: 'site', token: site.access_token };
	return null;
}
function storedOwner() {
	try { return localStorage.getItem(OWNER_KEY); } catch { return activeOwner; }
}
function rememberOwner(value) {
	activeOwner = value;
	try {
		if (value) localStorage.setItem(OWNER_KEY, value);
		else localStorage.removeItem(OWNER_KEY);
	} catch { /* В приватном режиме привязка живёт до закрытия окна. */ }
}
async function registration() {
	let timer;
	try {
		return await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => {
			timer = setTimeout(() => reject(new Error('Приложение ещё обновляется. Перезапустите его и повторите.')), 10000);
		})]);
	} finally { clearTimeout(timer); }
}
async function saveSubscription(subscription, current, test = false) {
	const response = await fetch('/api/push', {
		method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${current.token}`, 'X-Account-Type': current.type },
		body: JSON.stringify({ subscription: subscription.toJSON(), test }), signal: AbortSignal.timeout(20000)
	});
	const data = await response.json().catch(() => ({}));
	if (!response.ok) throw new Error(data.error || 'Не удалось подключить уведомления');
}
/** @template T @param {() => Promise<T>} work @returns {Promise<T>} */
function serial(work) {
	const result = queue.then(work, work);
	queue = result.then(() => {}, () => {});
	return result;
}

export async function refreshPush() {
	if (!browser || !('serviceWorker' in navigator) || !('PushManager' in window)) {
		pushState.set('unsupported');
		return;
	}
	try {
		const response = await fetch('/api/push', { signal: AbortSignal.timeout(10000) });
		const data = await response.json().catch(() => ({}));
		if (!response.ok || !data.publicKey) throw new Error(data.error || 'Фоновая доставка пока недоступна');
		publicKey = data.publicKey;
		await syncPushAccount();
	} catch (error) {
		publicKey = null;
		pushState.set('unavailable');
		pushError.set('Фоновая доставка пока недоступна. События можно проверить в приложении.');
	}
}

/** При смене аккаунта отменяем старую подписку даже если сервер недоступен. */
export function syncPushAccount() {
	if (!browser || !get(authReady) || !('serviceWorker' in navigator) || !('PushManager' in window)) return Promise.resolve();
	return serial(async () => {
		try {
			const current = account();
			const reg = await navigator.serviceWorker.getRegistration();
			let subscription = await reg?.pushManager.getSubscription();
			if (subscription && storedOwner() !== current?.owner) {
				const removed = await subscription.unsubscribe();
				if (!removed) throw new Error('Не удалось отключить предыдущий аккаунт');
				subscription = null;
				rememberOwner(null);
			}
			if (!publicKey) return;
			if (!subscription || !current) { pushState.set('off'); return; }
			await saveSubscription(subscription, current);
			if (account()?.owner !== current.owner) {
				await subscription.unsubscribe();
				rememberOwner(null);
				pushState.set('off');
				return;
			}
			rememberOwner(current.owner);
			pushState.set('on');
			pushError.set('');
		} catch (error) {
			pushState.set('error');
			pushError.set(error.message);
		}
	});
}

export function canEnablePush() { return Boolean(publicKey); }

/** Разрешение уже запрошено непосредственно в обработчике нажатия (требование iOS). */
export function enablePush() {
	return serial(async () => {
		const current = account();
		if (!current) throw new Error('Войдите, чтобы подключить уведомления');
		if (!publicKey) throw new Error('Фоновая доставка пока недоступна');
		pushState.set('loading');
		let subscription;
		try {
			const reg = await registration();
			subscription = await reg.pushManager.getSubscription();
			if (subscription && storedOwner() !== current.owner) {
				if (!(await subscription.unsubscribe())) throw new Error('Не удалось отключить предыдущий аккаунт');
				subscription = null;
			}
			if (!subscription) {
				const padded = publicKey + '='.repeat((4 - (publicKey.length % 4)) % 4);
				const key = Uint8Array.from(atob(padded.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
				subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
			}
			await saveSubscription(subscription, current, true);
			if (account()?.owner !== current.owner) throw new Error('Аккаунт изменился. Подключите уведомления повторно.');
			rememberOwner(current.owner);
			pushState.set('on');
			pushError.set('');
			return 'granted';
		} catch (error) {
			// Не оставляем действующую подписку, если сервер не подтвердил подключение.
			await subscription?.unsubscribe().catch(() => {});
			rememberOwner(null);
			pushState.set('error');
			pushError.set(error.message || 'Не удалось подключить уведомления');
			return 'error';
		}
	});
}
