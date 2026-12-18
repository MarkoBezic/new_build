import { lanternState, lanternHint } from './lanterns.js';
import { menus, registerPanel } from './menus.js';
import { save, load } from './persistence.js';
import { progress } from './progress.js';
import { TABLETS } from './tablets.js';
import { PASSAGES, passageOpen, SLUICE_KEY } from './castle-passages.js';
import { LETTERS } from './castle.js';
import { CATCHES } from './fishing.js';
import { HATS, ownedHats } from './hats.js';
import { TRAILS } from './cosmetics.js';

// The Warden's Journal (J) — one tabbed book for everything the player is:
// Story (tablet fragments) · Collections (fish / hats / trails, silhouettes
// for the undiscovered) · Daily (tasks, treasure, streaks) · Records.
// Digits 1–4 switch tabs while open; tabs are tappable on mobile.

const TABS = ['📖 Story', '🐟 Collections', '📋 Daily', '🏆 Records', '🧭 Beginnings'];

// The opt-in checklist: things worth trying, each auto-ticking off the moment
// its evidence appears in saved state. For players who want a thread to pull
// without a banner nagging them (see whispers.js for the in-world hints).
const BEGINNINGS = [
  { label: 'Read a Warden tablet', done: () => (load('progress', {}).tablets || []).length > 0 },
  { label: 'Collect 3 resonant shards', done: () => (load('progress', {}).shards || []).length >= 3 },
  { label: 'Catch a fish', done: () => load('fishing:log', []).length > 0 },
  { label: 'Skip a stone across the pond', done: () => load('stoneBest', 0) > 0 },
  { label: 'Sail out on a boat', done: () => load('whispers:seen', []).includes('boat') },
  { label: 'Find the glider at the Icy Peaks summit', done: () => load('progress', {}).glider },
  { label: 'Explore Northkeep Castle', done: () => load('whispers:seen', []).includes('castle') },
  { label: 'Dive to the Sunken Ruins', done: () => load('dive:found', false) },
  { label: 'Claim a homestead in the Hamlet', done: () => !!load('home:mine', null) },
  { label: 'Wake the ley network at the standing stones', done: () => load('ley:awake', false) },
  { label: 'Light the three Warden lanterns', done: () => lanternState().size === 3 },
];

export function createJournal({ tasks, treasure, getEventSummary = () => '' }) {
  const panel = document.createElement('div');
  Object.assign(panel.style, {
    position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
    maxWidth: '520px', width: '90vw', maxHeight: '72vh', overflowY: 'auto',
    display: 'none', zIndex: '46', background: 'rgba(16,13,8,0.96)',
    color: '#EDE3C8', borderRadius: '14px', padding: '18px 24px',
    border: '1px solid rgba(212,168,90,0.4)', fontFamily: 'Georgia, serif',
    boxShadow: '0 8px 40px rgba(0,0,0,0.6)',
  });
  document.body.appendChild(panel);
  let open = false, tab = load('journal:tab', 4);
  if (!Number.isInteger(tab) || tab < 0 || tab > 4) tab = 4;

  let pinned = load('journal:pin', null), pinElapsed = 0;
  const pinHUD = document.createElement('p'); pinHUD.className = 'pinned-activity';
  document.body.appendChild(pinHUD);
  function update(dt) {
    pinElapsed -= dt;
    if (pinElapsed > 0) return;
    pinElapsed = 0.5;
    const activity = BEGINNINGS[pinned];
    const text = activity && !activity.done() ? activity.label : '';
    if (pinHUD.textContent !== text) pinHUD.textContent = text;
    pinHUD.style.display = text ? 'block' : 'none';
  }
  update(0);
  const dim = s => `<span style="opacity:0.45">${s}</span>`;
  const head = s => `<div style="color:#D4A85A;font-size:16px;margin:10px 0 6px">${s}</div>`;

  function storyTab() {
    let h = head(`The Warden Fragments — ${progress.count('tablets')} / ${TABLETS.length}`);
    for (const t of TABLETS) {
      h += progress.has('tablets', t.id)
        ? `<div style="margin-bottom:11px"><span style="color:#86E8C8">◈ ${t.title}</span><br><span style="font-size:13px;line-height:1.6">${t.text}</span></div>`
        : '';
    }
    h += `<p>${TABLETS.length - progress.count('tablets')} fragments remain to discover.</p>`;
    if (progress.get('crown')) h += `<div style="color:#FFD75A">👑 You wear the Warden's Crown.</div>`;
    const routes = PASSAGES.filter(passageOpen).map(r => r.name+' · '+r.lower.room+' ↔ '+r.upper.room);
    if (load(SLUICE_KEY, false)) routes.push('Pump room · Cistern ↔ Cell Block');
    if (routes.length || load('castle:undercroft', false)) {
      h += head(`Secret ways of Northkeep — ${routes.length} / ${PASSAGES.length+1}`);
      h += '<p>Amber seals open from below. Green seals work both ways.</p>';
      h += routes.map(line => `<div style="margin-bottom:6px">◆ ${line}</div>`).join('');
    }
    h += head(`Royal Letters of Northkeep — ${progress.count('letters')} / ${LETTERS.length}`);
    for (const l of LETTERS) {
      h += progress.has('letters', l.id)
        ? `<div style="margin-bottom:11px"><span style="color:#E8C23A">✒ ${l.title}</span><br><span style="font-size:13px;line-height:1.6">${l.text}</span></div>`
        : '';
    }
    h += `<p>${LETTERS.length - progress.count('letters')} letters remain in Northkeep.</p>`;
    return h;
  }

  function collectionsTab() {
    const species = load('fishing:species', []);
    let h = head(`Fish — ${species.length} / ${CATCHES.length}`);
    h += `<div style="font-size:13px;line-height:2">`;
    for (const c of CATCHES) {
      h += species.includes(c.name)
        ? `🐟 ${c.name} <span style="opacity:0.6;font-size:11px">(${c.rarity})</span><br>`
        : `${dim(`🐟 ？？？ — ${c.cond ? 'bites only under certain skies…' : c.rarity}`)}<br>`;
    }
    h += `</div>`;
    const hats = ownedHats();
    h += head(`Hats — ${hats.length} / ${Object.keys(HATS).length}`);
    h += `<div style="font-size:13px;line-height:2">` + Object.entries(HATS).map(([id, d]) =>
      hats.includes(id) ? `🎩 ${d.label}` : dim(`🎩 ？？？${d.price ? ` — ${d.price} 🐚 at Moss's` : ' — found somewhere high or hidden'}`),
    ).join('<br>') + `</div>`;
    const trails = progress.get('trails') ?? [];
    h += head(`Trails — ${trails.length - 1} / ${Object.keys(TRAILS).length - 1}`);
    h += `<div style="font-size:13px;line-height:2">` + Object.entries(TRAILS)
      .filter(([id]) => id !== 'none')
      .map(([id, d]) => trails.includes(id) ? `✨ ${d.label}` : dim(`✨ ？？？ — complete a shard set`))
      .join('<br>') + `</div>`;
    return h;
  }

  function dailyTab() {
    const t = treasure.getStatus();
    let h = head('Daily tasks');
    h += `<div style="font-size:13px;line-height:2">` + tasks.getPicks().map(p =>
      `${p.done ? '✅' : '⬜'} ${p.label}${p.prog && !p.done ? ` (${p.prog})` : ''}`,
    ).join('<br>') + `</div>`;
    h += `<div style="font-size:12px;opacity:0.7;margin-top:4px">Task streak: ${tasks.getStreak()} days</div>`;
    h += head('Island events');
    h += `<p>${getEventSummary()}</p>`;
    h += head('Daily treasure');
    h += `<div style="font-size:13px">${t.opened ? 'Found today ✓' : `“${t.hint}”`}</div>`;
    h += `<div style="font-size:12px;opacity:0.7;margin-top:4px">Treasure streak: ${t.streak} days · ${t.total} chests lifetime</div>`;
    return h;
  }

  function recordsTab() {
    const log = load('fishing:log', []);
    const big = log.reduce((a, c) => (c.kg > (a?.kg ?? 0) ? c : a), null);
    const race = load('race:best', null);
    const rampart = load('race:rampart', null);
    const sky = load('race:sky', null);
    const plinko = load('plinko:stats', { jackpots: 0 });
    const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
    const rows = [
      ['🐚 Shells', load('shells:count', 0)],
      ['✦ Shards', `${progress.count('shards')} / 34`],
      ['🪨 Best stone skip', `${load('stoneBest', 0)} skips`],
      ['🏁 Meadow Circuit best', race ? fmt(race.time) : '—'],
      ['🏰 Rampart Run best', rampart ? fmt(rampart.time) : '—'],
      ['🪂 Sky Circuit best', sky ? fmt(sky.time) : '—'],
      ['🎣 Biggest catch', big ? `${big.name}, ${big.kg} kg` : '—'],
      ['🎣 Fish caught', log.length >= 50 ? '50+' : log.length],
      ['🪙 Shellfall jackpots', plinko.jackpots],
      ['🗺 Places charted', `${(load('map:found', []) || []).length}`],
    ];
    return head('Records') + `<div style="font-size:13px;line-height:2.1">` +
      rows.map(([k, v]) => `${k}: <span style="color:#FFE9B8">${v}</span>`).join('<br>') + `</div>`;
  }

  function beginningsTab() {
    const done = BEGINNINGS.filter(b => b.done()).length;
    let h = head(`Beginnings — ${done} / ${BEGINNINGS.length}`);
    h += head('The lantern walk  ·  ' + lanternState().size + ' / 3');
    h += '<p style="margin-bottom:14px">' + lanternHint() + '</p>';
    h += `<div style="font-size:13px;line-height:2">` + BEGINNINGS.map(b => {
      const d = b.done();
      return `<div style="color:${d ? '#8FD158' : '#D8CDB4'}">${d ? '✅' : '⬜'} ${b.label}</div>`;
    }).join('') + `</div>`;
    h += `<label class="pin-picker">Keep one activity on screen<select aria-label="Pinned activity" data-pin><option value="">None</option>` + BEGINNINGS.map((b, i) => b.done() ? '' : `<option value="${i}" ${pinned === i ? 'selected' : ''}>${b.label}</option>`).join('') + `</select></label>`;
    return h;
  }

  function render() {
    save('journal:tab', tab);
    const tabsHtml = TABS.map((t, i) =>
      `<button data-tab="${i}" style="border:none;border-radius:8px;padding:4px 9px;margin:0 5px 4px 0;cursor:pointer;font:13px Georgia;
        background:${i === tab ? 'rgba(212,168,90,0.35)' : 'rgba(255,255,255,0.07)'};
        color:${i === tab ? '#FFD75A' : '#C8BDA0'}">${i + 1}. ${t}</button>`).join('');
    const body = [storyTab, collectionsTab, dailyTab, recordsTab, beginningsTab][tab]();
    panel.innerHTML =
      `<button type="button" class="panel-close" data-close-panel>Back to menu</button><h2>Journal</h2><div style="margin-bottom:6px">${tabsHtml}</div>` + body +
      `<div style="font-size:11px;opacity:0.5;margin-top:10px">1–5 to switch tabs · J to close</div>`;
    panel.querySelector('[data-close-panel]').addEventListener('click', () => menus.pause());
    panel.querySelector('[data-pin]')?.addEventListener('change', e => {
      pinned = e.target.value === '' ? null : Number(e.target.value);
      save('journal:pin', pinned); pinElapsed = 0; update(0);
    });
    panel.querySelectorAll('button[data-tab]').forEach(b =>
      b.addEventListener('click', () => { tab = parseInt(b.dataset.tab); render(); panel.querySelector(`[data-tab="${tab}"]`)?.focus(); }));
  }

  function toggle(force, toTab) {
    open = force ?? !open;
    if (toTab != null) tab = toTab;
    if (open) render();
    panel.style.display = open ? 'block' : 'none';
  }

  // The menu controller routes digits only to the active journal.
  function onKey(e) {
    const m = e.code.match(/^Digit([1-5])$/);
    if (m) { tab = parseInt(m[1]) - 1; render(); panel.querySelector(`[data-tab="${tab}"]`)?.focus(); return true; }
    return false;
  }

  registerPanel('journal', panel, toggle, onKey);
  return { onKey, update, isOpen: () => open };
}
