import { Anixart } from 'anixartjs';
import { browser } from '$app/environment';
import { get } from 'svelte/store';
import { userToken, endpointUrl } from './stores';

let client = null;

function getBaseUrl(endpoint) {
	const cleaned = String(endpoint || 'api.anixart.app')
		.trim()
		.replace(/^https?:\/\//, '')
		.replace(/\/+$/, '');
	return `https://${cleaned}`;
}

function isSafeToRetry(req) {
	const method = String(req?.method || 'GET').toUpperCase();
	if (method === 'GET') return true;
	const path = String(req?.path || '');
	return method === 'POST' && (path.startsWith('/filter/') || path.startsWith('/search/'));
}

function isTransientError(err) {
	if (!err) return false;
	const name = String(err.name || '');
	const msg = String(err.message || '');
	if (name === 'TypeError' || name === 'AbortError') return true;
	if (/failed to fetch|network|load failed|fetch|timeout|econnreset/i.test(msg)) return true;
	const status = Number(err.status || err.statusCode || 0);
	return status >= 500 && status < 600;
}

function createClient(token, endpoint) {
	const anix = new Anixart({
		token: token?.token || token || null,
		baseUrl: getBaseUrl(endpoint)
	});
	// api.anixart.app периодически сбрасывает соединения под нагрузкой (status: 0).
	// Повторяем только безопасные чтения/фильтры/поиск, чтобы не дублировать записи.
	const rawCall = anix.call.bind(anix);
	anix.call = async (req, ...rest) => {
		const attempts = isSafeToRetry(req) ? 3 : 1;
		let lastErr;
		for (let i = 0; i < attempts; i++) {
			try {
				return await rawCall(req, ...rest);
			} catch (err) {
				lastErr = err;
				if (i === attempts - 1 || !isTransientError(err)) throw err;
				await new Promise((r) => setTimeout(r, 300 * (i + 1) + Math.random() * 200));
			}
		}
		throw lastErr;
	};
	return anix;
}

/**
 * Слой совместимости: добавляет недостающие в anixartjs 0.1.x методы поиска
 * через прямой client.call(...) — как в исходном AniShiki.
 */
function applyCompat(endpoints, anix) {
	if (!endpoints || endpoints.__compat) return endpoints;
	const search = endpoints.search;
	if (search) {
		search.profileFavorites ??= (data, options) => search.favorties(data, options);
		search.profileHistory ??= (data, options) => search.history(data, options);
		search.profileList ??= (status, data = {}, options) => {
			const page = Number(data.page ?? 0);
			return anix.call({
				path: `/search/profile/list/${status}/${page}`,
				method: 'POST',
				json: { query: data.query ?? '', searchBy: data.searchBy },
				...options
			});
		};
	}
	Object.defineProperty(endpoints, '__compat', { value: true });
	return endpoints;
}

/** Получить (лениво созданный) клиент endpoints. Только в браузере. */
export function getApi() {
	if (!browser) return null;
	if (!client) client = createClient(get(userToken), get(endpointUrl));
	return applyCompat(client.endpoints, client);
}

/** Низкоуровневый клиент (для helper-методов getReleaseById/login и т.п.). */
export function getClient() {
	if (!browser) return null;
	if (!client) client = createClient(get(userToken), get(endpointUrl));
	return client;
}

/** Пересоздать клиента (после смены токена/эндпоинта). */
export function reinitApi() {
	client = createClient(get(userToken), get(endpointUrl));
	return applyCompat(client.endpoints, client);
}

/** Обновить токен без пересоздания клиента. */
export function setApiToken(token) {
	if (client) client.token = token?.token || token || null;
}

export default { getApi, getClient, reinitApi, setApiToken };
