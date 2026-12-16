import test from 'node:test';
import assert from 'node:assert/strict';
import { returnEpisodeString, fmtCount, dedupeById } from '../src/lib/utils.js';

test('returnEpisodeString не показывает мусорные «?» при известной одной части', () => {
	assert.equal(returnEpisodeString({ episodes_released: 11, episodes_total: null }), '11');
	assert.equal(returnEpisodeString({ episodes_released: 11, episodes_total: 0 }), '11');
	assert.equal(returnEpisodeString({ episodes_released: null, episodes_total: 12 }), '12');
	assert.equal(returnEpisodeString({ episodes_released: 0, episodes_total: 12 }), '12');
	assert.equal(returnEpisodeString({ episodes_released: 12, episodes_total: 12 }), '12');
	assert.equal(returnEpisodeString({ episodes_released: 5, episodes_total: 12 }), '5 из 12');
	assert.equal(returnEpisodeString({ episodes_released: null, episodes_total: null }), '?');
	assert.equal(returnEpisodeString({ episodes_released: 0, episodes_total: 0 }), '?');
});

test('fmtCount корректно склоняет и форматирует разряды', () => {
	assert.equal(fmtCount(1, ['оценка', 'оценки', 'оценок']), '1 оценка');
	assert.equal(fmtCount(2, ['оценка', 'оценки', 'оценок']), '2 оценки');
	assert.equal(fmtCount(5, ['оценка', 'оценки', 'оценок']), '5 оценок');
	assert.equal(fmtCount(21, ['тайтл', 'тайтла', 'тайтлов']), '21 тайтл');
	assert.match(fmtCount(160243, ['оценка', 'оценки', 'оценок']), /160[\s\u00a0]243 оценки/);
});

test('dedupeById отбрасывает повторы и элементы без id', () => {
	const out = dedupeById([{ id: 1 }, { id: 2 }, { id: 1 }, { id: null }, {}]);
	assert.deepEqual(out, [{ id: 1 }, { id: 2 }]);
});
