(function () {
  'use strict';

  function quietly(run) {
    try { return run(); } catch (_) {}
  }

  function id(prefix) {
    const bytes = new Uint8Array(8);
    quietly(() => window.crypto.getRandomValues(bytes)) ||
      bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
    return prefix + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  const { portal, gameSlug } = document.currentScript.dataset;
  const query = new URLSearchParams(location.search);
  const tag = (query.get('src') || query.get('utm_source') ||
    quietly(() => sessionStorage.getItem('dp_src_tag')) || '')
    .replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase().slice(0, 64);
  if (tag) quietly(() => sessionStorage.setItem('dp_src_tag', tag));

  if (portal === '1') {
    if (tag) document.querySelectorAll('a[href]').forEach(link => {
      const href = link.getAttribute('href');
      if (!/^(\.\/)?(cozy-shelf|nekogrid|secret-phone|neon-core|midnight-mandu|orbit-prism)\/(?:[?#]|$)/.test(href)) return;
      const url = new URL(href, location.href);
      if (url.searchParams.has('src')) return;
      url.searchParams.set('src', tag);
      link.setAttribute('href', href.split(/[?#]/)[0] + url.search + url.hash);
    });
    return;
  }

  if (!gameSlug || (navigator.webdriver === true && query.get('telemetry_test') !== '1')) return;

  let player = quietly(() => localStorage.getItem('dp_anon_pid_v1'));
  if (!/^p_[a-f0-9]{16}$/.test(player)) {
    player = id('p_');
    quietly(() => localStorage.setItem('dp_anon_pid_v1', player));
  }
  const session = id('s_');
  const now = () => performance.now();
  let since = document.visibilityState === 'visible' ? now() : null;
  let elapsed = 0, timer, ended = false;
  const active = () => elapsed + (since === null ? 0 : now() - since);
  const seconds = () => Math.min(7200, Math.floor(active() / 1000));

  function track(type, stage) {
    if (!/^(session_start|heartbeat|level_clear|game_over|share_click|session_end)$/.test(type)) return;
    quietly(() => fetch('https://kledywreyopwjohbptcm.supabase.co/rest/v1/rpc/record_game_ops_event', {
      method: 'POST', keepalive: type === 'session_end', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: {
        apikey: 'sb_publishable_E_F-8_S329mrqPsrFwekiw_Y1K4tENL',
        'Content-Type': 'application/json', Prefer: 'return=minimal'
      },
      body: JSON.stringify({
        p_game_slug: gameSlug, p_anon_player_id: player, p_session_id: session,
        p_event_type: type, p_source_tag: tag, p_duration_sec: type === 'session_start' ? 0 : seconds(),
        p_stage_reached: Number.isSafeInteger(stage) && stage > 0 ? stage : 0,
        p_locale: (navigator.language || '').split('-')[0].toLowerCase()
      })
    }).catch(() => {}));
  }

  function heartbeat() {
    const remaining = 30000 - active() % 30000;
    timer = setTimeout(() => {
      if (document.visibilityState !== 'visible') return;
      track('heartbeat');
      heartbeat();
    }, Math.ceil(remaining));
  }

  function end() {
    clearTimeout(timer);
    if (since !== null) elapsed += now() - since;
    since = null;
    if (!ended) track('session_end');
    ended = true;
  }

  function visibility() {
    if (document.visibilityState !== 'visible') end();
    else if (since === null) {
      ended = false;
      since = now();
      heartbeat();
    }
  }

  window.GameOpsTelemetry = { track, getSourceTag: () => tag, getActiveSeconds: seconds };
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', end);
  window.addEventListener('pageshow', visibility);
  track('session_start');
  if (since !== null) heartbeat();
})();
