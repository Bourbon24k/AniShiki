/**
 * «Покажись, когда приблизились».
 *
 * IntersectionObserver — основной механизм, но он молчит в некоторых
 * окружениях (встроенные веб-вью, страницы без отрисовки), а догрузка списков
 * от него зависит целиком. Поэтому рядом всегда живёт запасной вариант:
 * обычный слушатель прокрутки на ближайшем прокручиваемом предке.
 */

const MARGIN = 600;

/** Ближайший предок, который прокручивается (не требуем overflow прямо в момент монтирования). */
function scrollParent(node) {
	let el = node?.parentElement;
	while (el) {
		const style = getComputedStyle(el);
		if (/(auto|scroll|overlay)/.test(style.overflowY)) return el;
		el = el.parentElement;
	}
	return null;
}

/**
 * Вызвать callback, когда узел подошёл к области видимости.
 * @param {Element} node
 * @param {() => void} callback
 * @param {{ margin?: number, once?: boolean }} options
 * @returns {() => void} отписка
 */
export function whenNear(node, callback, { margin = MARGIN, once = false } = {}) {
	if (!node || typeof window === 'undefined') return () => {};

	let done = false;
	let observer = null;
	let timer = null;
	const container = scrollParent(node);
	const target = container || window;

	const cleanup = () => {
		done = true;
		clearTimeout(timer);
		observer?.disconnect();
		target.removeEventListener('scroll', check);
		window.removeEventListener('resize', check);
	};

	const fire = () => {
		if (done) return;
		if (once) cleanup();
		callback();
	};

	if (typeof IntersectionObserver !== 'undefined') {
		observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) fire();
			},
			{ rootMargin: `${margin}px 0px` }
		);
		observer.observe(node);
	}

	const check = () => {
		if (done) return;
		const rect = node.getBoundingClientRect();
		const limit = container ? container.getBoundingClientRect().bottom : window.innerHeight;
		if (rect.top - limit < margin) fire();
	};

	target.addEventListener('scroll', check, { passive: true });
	window.addEventListener('resize', check, { passive: true });
	// Первая проверка сразу: элемент мог оказаться в поле зрения без прокрутки.
	timer = setTimeout(check, 60);

	return cleanup;
}
