import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anixartNotificationCopy, mergeNotifications, notificationKey, notificationDeleteType } from '../src/lib/notification-copy.js';

test('серия берёт название и ссылку из episode.release', () => {
 const copy = anixartNotificationCopy({ type: 'episode', episode: { name: '16 серия', release: { id: 42, title_ru: 'Тестовый релиз', image: '/poster.png' }, source: { type: { name: 'Озвучка' } } } });
 assert.equal(copy.title, 'Новая серия: Тестовый релиз');
 assert.equal(copy.url, '/release/42');
 assert.match(copy.body, /16 серия/);
 assert.match(copy.body, /Озвучка/);
});

test('неизвестное событие не выдаётся за новую серию', () => {
 assert.equal(anixartNotificationCopy({ type: 'unknown' }).title, 'Новое событие Anixart');
});

test('автор ответа вложен в comment.profile', () => {
 assert.match(anixartNotificationCopy({ type: 'releaseComment', comment: { profile: { login: 'Автор' }, release: { id: 4 }, message: 'Ответ' } }).title, /Автор/);
});


test('совпадение ID разных типов не удаляет второе событие', () => {
 const rows = mergeNotifications([{ type: 'episode', id: 1 }], [{ type: 'friend', id: 1 }, { type: 'episode', id: 1, is_new: true }]);
 assert.equal(rows.length, 2);
 assert.equal(new Set(rows.map(notificationKey)).size, 2);
 assert.equal(rows[0].is_new, true);
 assert.equal(notificationDeleteType({ type: 'myCollection' }), 'my/collection/comment');
 assert.equal(notificationDeleteType({ type: 'unknown' }), null);
});

test('заявки используют статус REQUEST, спойлер скрыт в шторке', () => {
 assert.match(anixartNotificationCopy({ type: 'friend', status: 'REQUEST' }).body, /Отправил/);
 const copy = anixartNotificationCopy({ type: 'releaseComment', comment: { message: 'Секрет сюжета', is_spoiler: true } });
 assert.ok(!copy.body.includes('Секрет'));
});
