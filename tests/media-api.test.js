import test from 'node:test';
import assert from 'node:assert/strict';
import { supportsSource, parseHlsMaster, extractSource } from '../api/_lib/source.mjs';
import { extractKodik } from '../api/_lib/kodik.mjs';
import { rewriteManifest } from '../api/hls.js';

test('supportsSource принимает домены AniLibria/Liberty, RuTube, VK, OK и Sibnet', () => {
	assert.equal(supportsSource('https://anixart.libria.fun/public/iframe.php?id=10318&ep=1'), true);
	assert.equal(supportsSource('https://anilibria.top/public/iframe.php?id=10318&ep=1'), true);
	assert.equal(supportsSource('https://aniliberty.top/public/iframe.php?id=10318&ep=1'), true);
	assert.equal(supportsSource('https://rutube.ru/play/embed/94bf77cfc1de03934db962d4b7a7fe21'), true);
	assert.equal(supportsSource('https://vkvideo.ru/video_ext.php?oid=1&id=2&hash=abc'), true);
	assert.equal(supportsSource('https://video.sibnet.ru/shell.php?videoid=12345'), true);
	assert.equal(supportsSource('https://evil.example.com/embed/1'), false);
	assert.equal(supportsSource('http://rutube.ru/play/embed/abc'), false);
});

test('parseHlsMaster извлекает качества без сдвига lastIndex между вызовами', () => {
	const master = [
		'#EXTM3U',
		'#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1920x1080',
		'/streams/1080.m3u8',
		'#EXT-X-STREAM-INF:BANDWIDTH=1000000,RESOLUTION=1280x720',
		'720.m3u8'
	].join('\n');
	const first = parseHlsMaster(master, 'https://bl.rutube.ru/route/master.m3u8');
	const second = parseHlsMaster(master, 'https://bl.rutube.ru/route/master.m3u8');
	assert.deepEqual(first, {
		1080: 'https://bl.rutube.ru/streams/1080.m3u8',
		720: 'https://bl.rutube.ru/route/720.m3u8'
	});
	assert.deepEqual(second, first);
});

test('extractKodik отклоняет чужие домены (защита от SSRF)', async () => {
	await assert.rejects(() => extractKodik('https://example.com/seria/1/hash/720p'), /unsupported kodik host/);
	await assert.rejects(() => extractSource('https://example.com/embed/1'), /unsupported player source/);
});

test('rewriteManifest разворачивает относительные сегменты и URI ключей', () => {
	const src = '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\nseg-1.ts';
	const out = rewriteManifest(src, 'https://p14.solodcdn.com/s/m/manifest.m3u8');
	assert.match(out, /URI="https:\/\/p14\.solodcdn\.com\/s\/m\/key\.bin"/);
	assert.match(out, /\nhttps:\/\/p14\.solodcdn\.com\/s\/m\/seg-1\.ts$/);
});
