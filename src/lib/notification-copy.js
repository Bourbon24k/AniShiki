/**
 * Описание системного уведомления. Данные из базы должны быть полезны и в
 * шторке ОС: «Новое уведомление» не объясняет человеку, зачем открывать
 * приложение. Старые строки тоже приводим к осмысленному тексту.
 */
export function notificationCopy(row = {}) {
	const type = String(row.type || '');
	const title = String(row.title || '').trim();
	const body = String(row.body || '').trim();
	if (title && title.toLowerCase() !== 'новое уведомление') {
		return { title, body: body || fallbackBody(type) };
	}
	if (type === 'friend_request') return { title: 'Новая заявка в друзья', body: body || 'Откройте раздел «Друзья», чтобы ответить.' };
	if (type === 'friend_accepted') return { title: 'Заявка в друзья принята', body: body || 'Теперь вы друзья.' };
	if (type === 'comment') return { title: 'Новый ответ на комментарий', body: body || 'Откройте релиз, чтобы прочитать ответ.' };
	if (type === 'episode') return { title: 'Новая серия', body: body || 'Вышла новая серия в тайтле из списка «Смотрю».' };
	return { title: 'Новое событие в AniShiki', body: body || 'Откройте раздел «События», чтобы посмотреть подробности.' };
}

function fallbackBody(type) {
	if (type === 'friend_request') return 'Откройте раздел «Друзья», чтобы ответить.';
	if (type === 'friend_accepted') return 'Теперь вы друзья.';
	if (type === 'comment') return 'Откройте релиз, чтобы прочитать ответ.';
	if (type === 'episode') return 'Вышла новая серия в тайтле из списка «Смотрю».';
	return '';
}

/** Формат API: у серии релиз вложен в episode, у ответа автор — в comment. */
export function anixartNotificationCopy(row = {}) {
	const type = String(row.type || '');
	const profile = row.by_profile || row.comment?.profile || row.profile;
	const who = profile?.login;
	const release = row.episode?.release || row.release || row.comment?.release;
	const rid = typeof release === 'object' ? release?.id : release;
	const releaseTitle = typeof release === 'object' ? release?.title_ru || release?.title : '';
	const collection = row.comment?.collection || row.collection;
	const cid = typeof collection === 'object' ? collection?.id : collection;
	const base = { image: release?.image, avatar: profile?.avatar };
	if (type === 'friend') return {
		...base,
		title: who || 'Событие в друзьях',
		body: String(row.status).toUpperCase() === 'REQUEST' ? 'Отправил(а) заявку в друзья' : 'Принял(а) заявку в друзья',
		url: profile?.id ? `/profile/${profile.id}` : '/friends'
	};
	if (type === 'releaseComment') return {
		...base,
		title: who ? `${who} ответил(а) на комментарий` : 'Новый ответ на комментарий',
		body: row.comment?.is_spoiler ? 'Ответ содержит спойлер' : row.comment?.message || 'Откройте релиз, чтобы прочитать ответ.',
		url: rid ? `/release/${rid}` : '/notifications'
	};
	if (type === 'collectionComment' || type === 'myCollection') return {
		...base,
		title: who ? `${who} написал(а) в коллекции` : 'Новый комментарий в коллекции',
		body: row.comment?.is_spoiler ? 'Комментарий содержит спойлер' : row.comment?.message || 'Откройте коллекцию, чтобы прочитать комментарий.',
		url: cid ? `/collection/${cid}` : '/collections'
	};
	if (type === 'relatedRelease') return {
		...base, title: 'Новый связанный релиз',
		body: releaseTitle || 'Добавлен новый релиз.', url: rid ? `/release/${rid}` : '/notifications'
	};
	if (type === 'episode') return {
		...base,
		title: releaseTitle ? `Новая серия: ${releaseTitle}` : 'Новая серия',
		body: [row.episode?.name, row.episode?.source?.type?.name].filter(Boolean).join(' · ') || 'Серия доступна к просмотру.',
		url: rid ? `/release/${rid}` : '/notifications'
	};
	if (['article', 'articleComment', 'myArticle'].includes(type)) return {
		...base, title: type === 'article' ? (who ? `${who} опубликовал(а) статью` : 'Новая статья') : 'Новый комментарий к статье',
		body: row.comment?.is_spoiler ? 'Комментарий содержит спойлер' : row.comment?.message || '', url: '/feed'
	};
	return { ...base, title: row.title || 'Новое событие Anixart', body: row.message || '', url: '/notifications' };
}

export function notificationKey(row) {
	return `${row.type || 'event'}:${row.id}`;
}

/** Числовой ID уникален только внутри типа события. */
export function mergeNotifications(previous, incoming) {
	const rows = new Map(previous.map((row) => [notificationKey(row), row]));
	for (const row of incoming) rows.set(notificationKey(row), row);
	return [...rows.values()];
}

export function notificationDeleteType(row) {
	return ({ friend: 'friend', episode: 'episode', relatedRelease: 'related/release',
		releaseComment: 'releaseComment', collectionComment: 'collectionComment',
		myCollection: 'my/collection/comment', article: 'article',
		articleComment: 'article/comment', myArticle: 'my/article/comment' })[row.type] || null;
}
