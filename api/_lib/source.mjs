// Прямые потоки для источников, отличных от Kodik.
//
// Anixart отдаёт только URL встраиваемого плеера. Браузер не может прочитать
// чужой iframe (same-origin), поэтому извлечение выполняется здесь и только
// для явно известных провайдеров. Это не открытый прокси: адреса и домены
// проверяются до любого сетевого запроса.

import { OKParser, SibnetParser, VKVideoParser } from 'anixartjs';
import { proxyFetch } from './proxy.mjs';

const ANI_HOSTS = new Set([
	'aniliberty.top',
	'www.aniliberty.top',
	'anilibria.top',
	'www.anilibria.top',
	'anilibria.tv',
	'www.anilibria.tv',
	'anixart.libria.fun',
	'libria.fun'
]);
const RUTUBE_HOSTS = new Set(['rutube.ru', 'www.rutube.ru']);
const VK_HOSTS = new Set(['vk.com', 'www.vk.com', 'vkvideo.ru', 'www.vkvideo.ru']);
const OK_HOSTS = new Set(['ok.ru', 'www.ok.ru']);
const SIBNET_HOSTS = new Set(['video.sibnet.ru']);

const UA =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function cleanUrl(value) {
	let valueUrl = String(value || '').trim();
	if (valueUrl.startsWith('//')) valueUrl = `https:${valueUrl}`;
	if (valueUrl && !/^https?:/i.test(valueUrl)) valueUrl = `https://${valueUrl}`;
	const parsed = new URL(valueUrl);
	if (parsed.protocol !== 'https:') throw new Error('only https sources are supported');
	return parsed;
}

function qualityMap(links) {
	/** @type {Record<string, string>} */
	const qualities = {};
	for (const [quality, value] of Object.entries(links || {})) {
		const url = typeof value === 'string' ? value : value?.src;
		if (typeof url === 'string' && /^https:\/\//i.test(url)) qualities[String(quality)] = url;
	}
	return qualities;
}

function defaultQuality(qualities) {
	const keys = Object.keys(qualities);
	const numeric = keys.map(Number).filter(Number.isFinite).sort((a, b) => b - a);
	return String(numeric[0] ?? keys[0] ?? '');
}

function timing(part) {
	const start = Number(part?.start);
	const stop = Number(part?.stop);
	return Number.isFinite(stop) && stop > 0
		? { start: Number.isFinite(start) && start >= 0 ? start : 0, stop }
		: null;
}

/** Разобрать HLS master playlist на карту { height -> url } без общего lastIndex. */
export function parseHlsMaster(text, baseUrl) {
	const links = {};
	const lines = String(text || '').split(/\r?\n/);
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i].trim();
		if (!line.startsWith('#EXT-X-STREAM-INF')) continue;
		const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
		const height = resMatch?.[1];
		let next = '';
		for (let j = i + 1; j < lines.length; j++) {
			const candidate = lines[j].trim();
			if (candidate && !candidate.startsWith('#')) {
				next = candidate;
				i = j;
				break;
			}
		}
		if (!height || !next) continue;
		try {
			links[height] = new URL(next, baseUrl).toString();
		} catch {
			/* пропускаем битую строку */
		}
	}
	return links;
}

async function extractAniLiberty(parsed) {
	const id = parsed.searchParams.get('id');
	const ordinal = Number(parsed.searchParams.get('ep'));
	if (!/^\d+$/.test(id || '') || !Number.isInteger(ordinal) || ordinal < 1) {
		throw new Error('AniLibria link does not contain id and episode');
	}
	let release = null;
	let lastStatus = 0;
	for (const host of ['anilibria.top', 'aniliberty.top']) {
		try {
			const response = await fetch(`https://${host}/api/v1/anime/releases/${id}`, {
				headers: { Accept: 'application/json', 'User-Agent': 'AniShiki/1.0' },
				signal: AbortSignal.timeout(12000)
			});
			lastStatus = response.status;
			if (!response.ok) continue;
			const ct = response.headers.get('content-type') || '';
			if (!ct.includes('json')) continue;
			release = await response.json();
			if (release?.episodes?.length) break;
		} catch {
			/* пробуем следующий домен API */
		}
	}
	if (!release) throw new Error(`AniLibria API ${lastStatus || 'unreachable'}`);
	const episode = (release?.episodes || []).find((item) => Number(item?.ordinal) === ordinal);
	if (!episode) throw new Error('AniLibria episode not found');
	const qualities = qualityMap({ 1080: episode.hls_1080, 720: episode.hls_720, 480: episode.hls_480 });
	if (!Object.keys(qualities).length) throw new Error('AniLibria stream not found');
	return {
		provider: 'AniLibria',
		qualities,
		default: defaultQuality(qualities),
		intro: timing(episode.opening),
		ending: timing(episode.ending)
	};
}

/**
 * Свой парсер RuTube вместо RutubeParser из anixartjs:
 * 1) anixartjs падал с TypeError на Vercel (fra1), когда RuTube резал EU IP
 *    и не отдавал video_balancer;
 * 2) используем KODIK_PROXY (если задан) и свежий разбор m3u8 без общего lastIndex.
 */
async function extractRutube(parsed) {
	const m = parsed.pathname.match(/\/(?:play\/embed|video)\/([a-zA-Z0-9]+)/);
	const videoId = m?.[1];
	if (!videoId) throw new Error('RuTube video id not found');
	const optsUrl = `https://rutube.ru/api/play/options/${videoId}/?no_404=true&referer&pver=v2`;
	const res = await proxyFetch(optsUrl, {
		headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://rutube.ru/' }
	});
	if (!res.ok) throw new Error(`RuTube API ${res.status}`);
	const body = /** @type {any} */ (await res.json());
	const balancerUrl = body?.video_balancer?.default || body?.video_balancer?.m3u8;
	if (!balancerUrl) {
		throw new Error(body?.acl_access?.err_text || 'RuTube stream unavailable');
	}
	const m3u8Res = await proxyFetch(balancerUrl, {
		headers: { 'User-Agent': UA, Referer: 'https://rutube.ru/' }
	});
	if (!m3u8Res.ok) throw new Error(`RuTube playlist ${m3u8Res.status}`);
	const master = await m3u8Res.text();
	const links = parseHlsMaster(master, m3u8Res.url || balancerUrl);
	const qualities = qualityMap(links);
	if (!Object.keys(qualities).length) {
		// Если в ответе уже конкретный плейлист без вариантов качества, отдаём его целиком.
		if (master.includes('#EXTM3U') && /^https:\/\//i.test(balancerUrl)) {
			return {
				provider: 'RuTube',
				qualities: { auto: balancerUrl },
				default: 'auto',
				intro: null,
				ending: null
			};
		}
		throw new Error('RuTube stream not found');
	}
	return {
		provider: 'RuTube',
		qualities,
		default: defaultQuality(qualities),
		intro: null,
		ending: null
	};
}

/**
 * Получить HLS/MP4 для известных внешних плееров.
 * @returns {Promise<{provider: string, qualities: Record<string,string>, default: string, intro: {start:number,stop:number}|null, ending: {start:number,stop:number}|null}>}
 */
export async function extractSource(embedUrl) {
	const parsed = cleanUrl(embedUrl);
	if (ANI_HOSTS.has(parsed.hostname)) return extractAniLiberty(parsed);
	if (RUTUBE_HOSTS.has(parsed.hostname)) return extractRutube(parsed);

	let links;
	let provider;
	if (VK_HOSTS.has(parsed.hostname)) {
		provider = 'VK Видео';
		// В anixartjs _regExpDirectLink имеет флаг /g на классе: сбрасываем lastIndex между вызовами.
		const vkRe = /** @type {any} */ (VKVideoParser)._regExpDirectLink;
		if (vkRe) vkRe.lastIndex = 0;
		links = await VKVideoParser.getDirectLinks(parsed.toString());
	} else if (OK_HOSTS.has(parsed.hostname)) {
		provider = 'OK Видео';
		const okRe = /** @type {any} */ (OKParser)._regExpDirectLink;
		if (okRe) okRe.lastIndex = 0;
		links = await OKParser.getDirectLinks(parsed.toString());
	} else if (SIBNET_HOSTS.has(parsed.hostname)) {
		provider = 'Sibnet';
		const url = await SibnetParser.getDirectLink(parsed.toString());
		links = url ? { auto: url } : null;
	} else {
		throw new Error('unsupported player source');
	}
	const qualities = qualityMap(links);
	if (!Object.keys(qualities).length) throw new Error(`${provider} stream not found`);
	return { provider, qualities, default: defaultQuality(qualities), intro: null, ending: null };
}

export function supportsSource(value) {
	try {
		const host = cleanUrl(value).hostname;
		return (
			ANI_HOSTS.has(host) ||
			RUTUBE_HOSTS.has(host) ||
			VK_HOSTS.has(host) ||
			OK_HOSTS.has(host) ||
			SIBNET_HOSTS.has(host)
		);
	} catch {
		return false;
	}
}
