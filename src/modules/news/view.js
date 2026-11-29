P.define('news.view', (use) => {
  const { h, fmtAge, fmtDate, parseDate } = use('util');
  const ui = use('ui');
  const t = (k, p) => use('i18n').t(k, p);
  const news = () => use('news');

  const topicLabel = (topic) => t(`news.topics.${topic || 'general'}`);
  const topicIcon = (topic) => news().TOPIC_ICON[topic] || 'newspaper';

  function clock(iso) {
    const d = parseDate(iso);
    if (!d) return '';
    const sameDay = d.toDateString() === new Date().toDateString();
    return sameDay
      ? fmtDate(d, { hour: '2-digit', minute: '2-digit' })
      : fmtDate(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function timeEl(iso, { approx = false } = {}) {
    const d = parseDate(iso);
    if (!d) return null;
    return h('time', { class: 'news-time', datetime: d.toISOString(), title: fmtDate(d, { dateStyle: 'full', timeStyle: 'short' }) },
      approx ? t('news.item.fetched', { age: fmtAge(iso) }) : `${clock(iso)} · ${fmtAge(iso)}`);
  }

  function kindBadge(kind) {
    const k = ['official', 'media', 'custom'].includes(kind) ? kind : 'media';
    return h('span', { class: ['news-kind', `news-kind-${k}`] }, ui.icon(k === 'official' ? 'landmark' : k === 'custom' ? 'rss' : 'newspaper', { size: 14 }), t(`news.kind.${k}`));
  }

  function levelStatus(level) {
    const lvl = ['critical', 'warning', 'watch', 'unknown', 'ok'].includes(level) ? level : 'unknown';
    return ui.status(lvl, t(`news.level.${lvl}`));
  }

  function headline(text, href, cls = 'news-link') {
    if (!href) return h('span', { class: [cls, 'is-plain'] }, text);
    // One inline wrapper, so the arrow stays after the last word when the link is a flex box.
    return h('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer' }, h('span', null, text,
      h('span', { class: 'visually-hidden' }, ` (${t('news.item.opensNew')})`),
      ui.icon('arrow-up-right', { size: 14, cls: 'news-ext' })));
  }

  function itemRow(it) {
    return h('li', { class: ['news-item', it.alert && 'is-alert', it.level && `is-${it.level}`], dataset: { topic: it.topic, feed: it.feedId } },
      h('p', { class: 'news-tag' }, ui.icon(topicIcon(it.topic), { size: 16, cls: 'news-tag-icon' }), h('span', null, topicLabel(it.topic))),
      h('div', { class: 'news-body' },
        h('h3', { class: 'news-title', lang: it.lang || null }, headline(it.title, it.link)),
        h('p', { class: 'news-meta' },
          h('span', { class: 'news-source' }, it.source),
          kindBadge(it.sourceType),
          it.alert && it.level ? levelStatus(it.level) : null,
          timeEl(it.at, { approx: it.undated }))));
  }

  function alertRow(a, { onDismiss } = {}) {
    return h('li', { class: ['news-alert', `is-${a.level}`], dataset: { alert: a.id } },
      levelStatus(a.level),
      h('div', { class: 'news-alert-body' },
        h('p', { class: 'news-alert-title' }, headline(a.title, a.href, 'news-alert-link')),
        h('p', { class: 'news-meta' },
          h('span', { class: 'news-source' }, a.source),
          a.km != null ? h('span', { class: 'news-km' }, t('news.alerts.distance', { km: use('util').fmtDistance(a.km) })) : null,
          timeEl(a.at))),
      onDismiss ? ui.button({
        icon: 'x', label: t('news.banner.dismiss', { title: a.title }), variant: 'ghost', iconOnly: true, size: 'sm', cls: 'news-alert-x',
        onClick: () => onDismiss(a),
      }) : null);
  }

  const announced = new Set();
  function claimAnnounce(id) {
    if (!id || announced.has(id)) return false;
    announced.add(id);
    return true;
  }

  return { claimAnnounce, topicLabel, topicIcon, timeEl, kindBadge, levelStatus, headline, itemRow, alertRow, clock };
});
