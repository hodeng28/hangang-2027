// 접속한 사람들끼리 나누는 실시간 채팅. 메시지는 DB에 저장되어 나중에 온 사람도 볼 수 있다.
import { CHAT } from './chat-config.js?v=7';
import { censor } from './filter.js';

const MAX_TEXT = 80, MAX_NAME = 10, KEEP = 100, COOLDOWN = 1500, FLOOD = 12;
const $ = (id) => document.getElementById(id);
const clean = (v, max) => (typeof v === 'string' ? [...v.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (c) => (c === '\u200d' ? c : ' ')).replace(/\s+/g, ' ').trim()].slice(0, max).join('') : '');
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장이 막혀 있으면 넘어간다 */ } } };

const loadLibrary = () => new Promise((ok, fail) => {
  const s = document.createElement('script'); s.src = 'vendor/supabase/supabase.js'; s.onload = ok; s.onerror = fail; document.head.append(s);
});

async function start() {
  const dock = $('chat-dock'), panel = $('chat'), log = $('chat-log'), text = $('chat-text'), name = $('chat-name'), send = $('chat-send'), toggle = $('chat-toggle'), status = $('chat-status');
  let unread = 0, lastSent = 0, online = false, windowAt = 0, windowCount = 0;
  name.value = clean(store.get('chat-name'), MAX_NAME) || `손님${Math.floor(1000 + Math.random() * 9000)}`;
  dock.hidden = false; document.body.classList.add('has-chat');
  new ResizeObserver(() => document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`)).observe(dock);
  // 화면 자판이 올라오면 채팅도 그 위로 올린다
  const view = window.visualViewport, lift = () => document.documentElement.style.setProperty('--keys', `${view.scale > 1.01 ? 0 : Math.max(Math.round(innerHeight - view.height - view.offsetTop), 0)}px`);
  if (view) { view.addEventListener('resize', lift); view.addEventListener('scroll', lift); }

  const label = () => { toggle.textContent = panel.hidden ? `채팅 보이기${unread ? ` (${unread > 99 ? '99+' : unread})` : ''}` : '채팅 숨기기'; };
  const show = (open) => {
    panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
    if (open) { unread = 0; log.scrollTop = log.scrollHeight; }
    label();
  };
  toggle.addEventListener('click', () => { show(panel.hidden); store.set('chat-open', panel.hidden ? '0' : '1'); });
  // 지난번 선택을 따르고, 처음이면 세로가 넉넉한 화면에서만 열어둔다
  const saved = store.get('chat-open'); show(saved ? saved === '1' : innerHeight >= 600);

  const setStatus = (on, message) => { online = on; send.disabled = !on; status.textContent = message; };
  // 받은 글은 항상 textContent로만 넣는다
  const add = (who, body, mine) => {
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    const row = document.createElement('li'), b = document.createElement('b'), span = document.createElement('span');
    b.textContent = who; span.textContent = body; row.append(b, ' ', span); if (mine) row.className = 'mine';
    log.append(row); while (log.children.length > KEEP) log.firstChild.remove();
    if (atEnd || mine) log.scrollTop = log.scrollHeight;
    if (panel.hidden) { unread++; label(); }
  };

  setStatus(false, '연결 중…');
  try { await loadLibrary(); } catch { setStatus(false, '채팅을 불러오지 못했습니다'); return; }
  const client = window.supabase.createClient(CHAT.url, CHAT.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

  // 최근 10분간 대화 불러오기
  const loadRecent = async () => {
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data } = await client.from('messages').select('name, content').gte('created_at', tenMinAgo).order('id', { ascending: true }).limit(50);
    if (data) for (const m of data) add(censor(m.name), censor(m.content), false);
  };
  loadRecent().catch(() => {}); // 테이블 없어도 실시간 채팅은 작동

  const channel = client.channel(CHAT.room, { config: { broadcast: { self: false, ack: true } } });
  channel.on('broadcast', { event: 'say' }, ({ payload }) => {
    const body = censor(clean(payload?.text, MAX_TEXT)), who = censor(clean(payload?.name, MAX_NAME)) || '손님'; if (!body) return;
    // 도배로 화면이 멈추지 않도록 1초에 보여주는 수를 제한한다
    const now = performance.now(); if (now - windowAt > 1000) { windowAt = now; windowCount = 0; }
    if (++windowCount <= FLOOD) add(who, body, false);
  }).subscribe((s) => (s === 'SUBSCRIBED' ? setStatus(true, '') : setStatus(false, '연결이 끊겨 다시 연결하는 중…')));

  $('chat-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawBody = clean(text.value, MAX_TEXT), now = performance.now(); if (!rawBody || !online) return;
    if (lastSent && now - lastSent < COOLDOWN) { status.textContent = '조금만 천천히 보내주세요'; return; }
    lastSent = now;
    const body = censor(rawBody);
    const who = censor(clean(name.value, MAX_NAME)) || '손님'; name.value = who; store.set('chat-name', who); text.value = '';
    const result = await channel.send({ type: 'broadcast', event: 'say', payload: { name: who, text: body } }).catch(() => 'error');
    if (result === 'ok') {
      add(who, body, true);
      // DB에 저장 (실패해도 실시간은 작동하니 무시)
      client.from('messages').insert({ name: who, content: body }).then();
      if (online) status.textContent = '';
    } else { if (!text.value) text.value = body; status.textContent = '보내지 못했어요. 다시 눌러주세요'; }
  });
  // 한글 조합을 확정하는 Enter로는 보내지 않는다
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.isComposing) e.preventDefault(); });
}

if (CHAT.url && CHAT.key) start();
