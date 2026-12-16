import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Эмуляция serverless-функций /api/kodik, /api/source и /api/hls на dev-сервере
// (в проде их отдаёт Vercel).
const devApiMiddleware = {
	name: 'dev-api-middleware',
	configureServer(server) {
		server.middlewares.use('/api/kodik', async (req, res) => {
			const target = new URL(req.url, 'http://localhost').searchParams.get('url');
			res.setHeader('Content-Type', 'application/json; charset=utf-8');
			try {
				const { extractKodik } = await import('./api/_lib/kodik.mjs');
				const data = await extractKodik(target);
				res.end(JSON.stringify(data));
			} catch (e) {
				res.statusCode = 502;
				res.end(JSON.stringify({ error: String(e?.message || e) }));
			}
		});
		server.middlewares.use('/api/source', async (req, res) => {
			const target = new URL(req.url, 'http://localhost').searchParams.get('url');
			res.setHeader('Content-Type', 'application/json; charset=utf-8');
			try {
				const { extractSource } = await import('./api/_lib/source.mjs');
				const data = await extractSource(target);
				res.end(JSON.stringify(data));
			} catch (e) {
				res.statusCode = 502;
				res.end(JSON.stringify({ error: String(e?.message || e) }));
			}
		});
		server.middlewares.use('/api/hls', async (req, res) => {
			const { default: hlsHandler } = await import('./api/hls.js');
			await hlsHandler(req, res);
		});
	}
};

export default defineConfig({
	plugins: [sveltekit(), devApiMiddleware],
	server: {
		// Dev-прокси на случай CORS-ограничений Anixart API.
		// Фронт обращается к https://api.anixart.app напрямую; если браузер блокирует —
		// можно переключить endpoint в настройках на путь через этот прокси.
		proxy: {
			'/anixart-proxy': {
				target: 'https://api.anixart.app',
				changeOrigin: true,
				secure: true,
				rewrite: (path) => path.replace(/^\/anixart-proxy/, '')
			}
		}
	}
});
