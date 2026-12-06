import { ratingText, selectGames, stages } from './catalog.mjs';

const $ = id => document.getElementById(id);
const filters = $('filters');
const cards = $('cards');
const dialog = $('review-dialog');
const form = $('review-form');
const submit = form.querySelector('button[type=submit]');
const nameField = form.elements.reviewerName;
const roleField = form.elements.reviewerRole;
const nameKey = 'dp_reviewer_name';
const roleKey = 'dp_reviewer_role';
const roles = { owner: '주인님', codev: '공동개발자', tester: '테스터' };
const tags = ['재밌음', '조작감 개선', '난이도 조절', 'UI·가독성', '버그 제보', '출시 추천'];
const dateFormat = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
const rpcBase = 'https://kledywreyopwjohbptcm.supabase.co/rest/v1/rpc/';
const apikey = 'sb_publishable_E_F-8_S329mrqPsrFwekiw_Y1K4tENL';

let games = [];
let summaries = {};
let reviews = [];
let reviewStatus = 'loading';
let readSequence = 0;
let selected;
let opener;
let rating = 0;
let sending = false;
let toastTimer;
const cardNodes = new Map();

function stored(store, key, value) {
  try {
    if (value === undefined) return window[store].getItem(key);
    window[store].setItem(key, value);
  } catch {
    // The portal remains usable when storage is blocked.
  }
}

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function chip(text, color = 't-muted') {
  return element('span', text, 'tag ' + color);
}

function gameLink(path) {
  const query = new URLSearchParams(location.search);
  // Match the preserved telemetry script's source precedence and normalization.
  const src = (query.get('src') || query.get('utm_source') ||
    stored('sessionStorage', 'dp_src_tag') || '').replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase().slice(0, 64);
  const url = new URL(path, location.href);
  if (src && !url.searchParams.has('src')) url.searchParams.set('src', src);
  return url.href;
}

function summaryText(slug) {
  if (summaries[slug]?.review_count || reviewStatus === 'ready') return ratingText(summaries[slug]);
  return reviewStatus === 'loading' ? '별점 불러오는 중…' : '별점을 불러오지 못했습니다.';
}

function createCard(game) {
  const card = $('card-template').content.firstElementChild.cloneNode(true);
  card.dataset.slug = game.slug;
  card.style.setProperty('--accent', game.accent);
  card.querySelector('h2').textContent = game.title;
  card.querySelector('.gdesc').textContent = game.summary;
  card.querySelector('.gtags').append(
    chip(stages[game.stage] || game.stage, 'stage'),
    ...[`📅 ${game.devDate}`, game.version, game.genre, game.playStyle, `⏱ ${game.estPlayTime}`].map(value => chip(value))
  );
  const shots = card.querySelector('.shots');
  shots.classList.toggle('single', game.thumbs.length === 1);
  game.thumbs.forEach((path, index) => {
    const img = element('img');
    img.src = path;
    img.alt = `${game.title} 화면 ${index + 1}`;
    img.loading = 'lazy';
    shots.append(img);
  });
  card.querySelector('ol').append(...game.howto.map(step => element('li', step)));
  const href = gameLink(game.path);
  card.querySelectorAll('.gacts a').forEach(link => { link.href = href; });
  const reviewButton = card.querySelector('.review-btn');
  reviewButton.addEventListener('click', () => openReview(game, reviewButton));
  return card;
}

function renderCards() {
  if (filters.hidden) return;
  const shown = selectGames(games, Object.fromEntries(new FormData(filters)), summaries);
  $('count').textContent = `총 ${games.length}개 중 ${shown.length}개 표시`;
  $('catalog-status').textContent = shown.length ? '' : '조건에 맞는 게임이 없습니다.';
  const nodes = shown.map(game => {
    if (!cardNodes.has(game.slug)) cardNodes.set(game.slug, createCard(game));
    const card = cardNodes.get(game.slug);
    const bar = card.querySelector('.rating-bar p');
    const text = summaryText(game.slug);
    if (bar.textContent !== text) bar.textContent = text;
    return card;
  });
  const visible = new Set(nodes);
  [...cards.children].filter(node => !visible.has(node)).forEach(node => node.remove());
  nodes.forEach((node, index) => {
    if (cards.children[index] !== node) cards.insertBefore(node, cards.children[index] || null);
  });
}

function fillOptions(field, values, labels = {}) {
  filters.elements[field].append(...values.map(value => new Option(labels[value] || value, value)));
}

async function loadGames() {
  $('catalog-status').textContent = '게임 목록을 불러오는 중…';
  $('catalog-retry').hidden = true;
  try {
    const response = await fetch('data/games.json');
    if (!response.ok) throw new Error('Catalog request failed');
    games = await response.json();
    $('kicker').textContent = `PLAYABLE TEST LAB · ${games.length} GAMES`;
    for (const field of ['devMonth', 'genre', 'playStyle']) {
      const values = [...new Set(games.map(game => game[field]))];
      values.sort((a, b) => field === 'devMonth' ? b.localeCompare(a) : a.localeCompare(b, 'ko'));
      fillOptions(field, values);
    }
    fillOptions('stage', Object.keys(stages), stages);
    filters.hidden = false;
    renderCards();
  } catch {
    $('catalog-status').textContent = '게임 목록을 불러오지 못했습니다.';
    $('catalog-retry').hidden = false;
  }
}

async function rpc(method, payload) {
  const response = await fetch(rpcBase + method, {
    method: 'POST',
    credentials: 'omit',
    headers: { apikey, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Review request failed');
  return response.json();
}

async function refreshReviews() {
  const sequence = ++readSequence;
  try {
    const result = await rpc('get_public_demo_reviews', { p_limit: 200 });
    if (sequence !== readSequence) return;
    summaries = result.summary_by_slug || {};
    reviews = result.reviews || [];
    reviewStatus = 'ready';
  } catch {
    if (sequence !== readSequence || reviewStatus === 'ready') return;
    reviewStatus = 'error';
  }
  renderCards();
  renderFeedback();
}

function feedbackItem(review) {
  const item = element('li', undefined, 'feedback');
  const header = element('p');
  header.append(element('strong', review.reviewer_name), ' ', chip(roles[review.reviewer_role] || review.reviewer_role));
  const date = new Date(review.created_at);
  const meta = [`★ ${review.rating} / 5`, review.app_version, dateFormat.format(date)].filter(Boolean).join(' · ');
  item.append(header, element('p', meta, 'feedback-meta'));
  const chips = element('div', undefined, 'gtags');
  chips.append(...(review.tags || []).map(tag => chip(tag)));
  if (review.resolved) chips.append(chip('✅ 수정 반영됨', 'resolved'));
  if (chips.childElementCount) item.append(chips);
  if (review.comment) item.append(element('p', review.comment));
  if (review.resolved && review.resolved_note) item.append(element('p', review.resolved_note));
  return item;
}

function renderFeedback() {
  if (!dialog.open || !selected) return;
  $('review-summary').textContent = summaryText(selected.slug);
  const list = reviews.filter(review => review.game_slug === selected.slug)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
  let message = '';
  if (reviewStatus === 'loading') message = '피드백을 불러오는 중…';
  else if (reviewStatus === 'error') message = '피드백을 불러오지 못했습니다.';
  else if (!list.length) message = summaries[selected.slug]?.review_count
    ? '최근 공개 목록에 이 게임의 피드백이 없습니다.'
    : '아직 등록된 피드백이 없습니다.';
  $('feedback-status').textContent = message;
  $('review-retry').hidden = reviewStatus !== 'error';
  const signature = JSON.stringify(list);
  if ($('feedback-list').dataset.signature !== signature) {
    $('feedback-list').dataset.signature = signature;
    $('feedback-list').replaceChildren(...list.map(feedbackItem));
  }
}

function toggle(label, parent, action, description) {
  const button = element('button', label, 'choice');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  if (description) button.setAttribute('aria-label', description);
  button.addEventListener('click', () => action(button));
  parent.append(button);
  return button;
}

function setRating(value) {
  rating = value;
  starButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i + 1 === value)));
}

const starButtons = [1, 2, 3, 4, 5].map(value =>
  toggle(`★${value}`, $('stars'), () => setRating(value), `${value}점`));
const tagButtons = tags.map(tag => toggle(tag, $('review-tags'), button => {
  button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
}));

function resetReview() {
  form.reset();
  nameField.value = stored('localStorage', nameKey) || '';
  const role = stored('localStorage', roleKey);
  roleField.value = Object.hasOwn(roles, role) ? role : 'tester';
  setRating(0);
  tagButtons.forEach(button => button.setAttribute('aria-pressed', 'false'));
}

function openReview(game, trigger) {
  selected = game;
  opener = trigger;
  $('review-title').textContent = game.title;
  $('review-version').textContent = game.version;
  $('form-status').textContent = '';
  hideToast();
  resetReview();
  dialog.showModal();
  renderFeedback();
}

function hideToast() {
  clearTimeout(toastTimer);
  $('review-toast').hidden = true;
  $('page-toast').hidden = true;
}

function showToast() {
  hideToast();
  const toast = dialog.open ? $('review-toast') : $('page-toast');
  toast.hidden = false;
  toast.textContent = '✅ 평가를 등록했습니다.';
  toastTimer = setTimeout(hideToast, 4500);
}

function addReview(review) {
  ++readSequence;
  if (reviews.some(entry => entry.id === review.id)) return;
  const previous = summaries[review.game_slug];
  const count = previous?.review_count || 0;
  const total = (previous?.avg_rating || 0) * count + review.rating;
  summaries[review.game_slug] = {
    review_count: count + 1,
    open_count: (previous?.open_count || 0) + Number(!review.resolved),
    avg_rating: total / (count + 1),
  };
  reviews.unshift(review);
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (sending) return;
  const author = nameField.value.trim();
  if (!author || !rating) {
    $('form-status').textContent = !author ? '작성자 이름을 입력해 주세요.' : '별점을 선택해 주세요.';
    (author ? starButtons[0] : nameField).focus();
    return;
  }
  const game = selected;
  const payload = {
    p_game_slug: game.slug,
    p_reviewer_name: author,
    p_reviewer_role: roleField.value,
    p_rating: rating,
    p_tags: tagButtons.filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.textContent),
    p_comment: form.elements.comment.value.trim(),
    p_app_version: game.version,
  };
  sending = true;
  submit.disabled = true;
  submit.textContent = '등록 중…';
  $('form-status').textContent = '';
  try {
    addReview(await rpc('submit_game_demo_review', payload));
    if (dialog.open && selected === game) resetReview();
    renderCards();
    renderFeedback();
    showToast();
    void refreshReviews();
  } catch {
    if (dialog.open) $('form-status').textContent = '평가 등록 응답을 받지 못했습니다. 목록을 확인한 뒤 다시 시도해 주세요.';
    void refreshReviews();
  } finally {
    sending = false;
    submit.disabled = false;
    submit.textContent = '⭐ 평가 등록';
  }
});

filters.addEventListener('submit', event => event.preventDefault());
filters.addEventListener('input', renderCards);
filters.addEventListener('reset', () => setTimeout(renderCards, 0));
$('catalog-retry').addEventListener('click', loadGames);
$('review-retry').addEventListener('click', refreshReviews);
$('close-review').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => opener?.focus());
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
nameField.addEventListener('input', () => stored('localStorage', nameKey, nameField.value));
roleField.addEventListener('change', () => stored('localStorage', roleKey, roleField.value));
$('share').addEventListener('click', async () => {
  const url = location.href.split('#')[0];
  try {
    await navigator.clipboard.writeText(url);
    $('share-status').textContent = '✅ 테스트 링크를 복사했습니다.';
  } catch {
    $('share-status').textContent = '테스트 링크 ' + url;
  }
});

void loadGames();
void refreshReviews();
setInterval(() => {
  if (!document.hidden) void refreshReviews();
}, 15000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refreshReviews();
});
