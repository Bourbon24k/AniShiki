// Общий SOCKS5-диспетчер для серверных запросов к источникам, которые
// режут дата-центровые IP Vercel (Kodik, RuTube и др.).
// Формат переменной окружения KODIK_PROXY: socks5://user:pass@host:port

import tls from 'node:tls';
import { SocksClient } from 'socks';
import { Agent, fetch as undiciFetch } from 'undici';

let dispatcher = null;
let initialized = false;

export function getProxyDispatcher() {
	if (initialized) return dispatcher;
	initialized = true;
	if (!process.env.KODIK_PROXY) return null;
	try {
		const pu = new URL(process.env.KODIK_PROXY);
		/** @type {import('socks').SocksProxy} */
		const proxy = {
			host: pu.hostname,
			port: Number(pu.port) || 1080,
			type: pu.protocol.startsWith('socks4') ? 4 : 5,
			userId: decodeURIComponent(pu.username || '') || undefined,
			password: decodeURIComponent(pu.password || '') || undefined
		};
		dispatcher = new Agent({
			connect: (opts, cb) => {
				SocksClient.createConnection({
					proxy,
					command: 'connect',
					destination: {
						host: opts.hostname,
						port: Number(opts.port) || (opts.protocol === 'https:' ? 443 : 80)
					}
				})
					.then(({ socket }) => {
						if (opts.protocol === 'https:') {
							const t = tls.connect(
								{ socket, servername: opts.servername || opts.hostname },
								() => cb(null, t)
							);
							t.on('error', (e) => cb(e, null));
						} else {
							cb(null, socket);
						}
					})
					.catch((e) => cb(e, null));
			}
		});
	} catch (e) {
		console.error('Некорректный KODIK_PROXY:', e?.message);
	}
	return dispatcher;
}

/** Выполнить запрос через SOCKS5-прокси (если задан KODIK_PROXY) с таймаутом. */
export function proxyFetch(url, options = {}) {
	const d = getProxyDispatcher();
	return undiciFetch(url, {
		...(d ? { dispatcher: d } : {}),
		signal: AbortSignal.timeout(15000),
		...options
	});
}
