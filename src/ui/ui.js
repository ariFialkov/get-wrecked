// DOM HUD, menu, toasts, big-win overlay and the shop / achievements / paytable panels.
import { save, persist, fmt } from '../save.js';
import { TIERS, TARGET_RTP, BET_STEPS, STAKE, hitRate, maxMult } from '../bet/paytables.js';
import { CATEGORIES } from '../meta/shop.js';
import { ACHIEVEMENTS } from '../meta/achievements.js';

const $ = (s) => document.querySelector(s);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export class UI {
  constructor(game) {
    this.game = game; this.shown = save.balance; this.targetObj = undefined; this.tab = 'balls'; this.panel = null;
    this.el = { balance: $('#balance'), scrap: $('#scrap'), bet: $('#bet-val'), target: $('#target'), pill: $('#win-pill'), banner: $('#banner'), toasts: $('#toasts'), big: $('#bigwin'), panel: $('#panel'), hint: $('#hint'), dot: $('#goal-dot') };
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      this.act(b.dataset.act, b);
    });
    this.el.panel.addEventListener('pointerdown', (e) => { if (e.target === this.el.panel) this.close(); });
    document.body.classList.toggle('muted', save.muted);
    this.setBet(); this.setScrap(); this.el.balance.textContent = fmt(save.balance);
  }

  act(a, el) {
    const g = this.game; g.audio.init();
    if (a === 'bet+' || a === 'bet-') { const n = Math.max(0, Math.min(BET_STEPS.length - 1, save.bet + (a === 'bet+' ? 1 : -1))); if (n !== save.bet) { save.bet = n; persist(); this.setBet(); g.audio.click(); this.targetObj = undefined; } else g.audio.deny(); }
    else if (a === 'sound') { save.muted = !save.muted; persist(); document.body.classList.toggle('muted', save.muted); g.audio.setMuted(save.muted); g.audio.click(); }
    else if (a === 'menu') { g.audio.click(); g.toMenu(); }
    else if (a === 'shop' || a === 'goals' || a === 'info') { g.audio.click(); this.open(a); }
    else if (a === 'close') { g.audio.click(); this.close(); }
    else if (a === 'tab') { g.audio.click(); this.tab = el.dataset.id; this.render(); }
    else if (a === 'item') this.item(el.dataset.cat, el.dataset.id);
    else if (a === 'refill') { g.refill(); el.closest('.toast')?.remove(); }
  }

  // ------------------------------------------------------------ HUD
  setBet() { this.el.bet.textContent = fmt(BET_STEPS[save.bet]); }
  setScrap(pop) { this.el.scrap.textContent = save.scrap.toLocaleString(); $('#panel-scrap').textContent = save.scrap.toLocaleString(); if (pop) this.pop($('#scrap-chip')); }
  pop(el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }

  /** Smoothly roll the displayed balance toward `target` cents. */
  tickBalance(target, dt) {
    if (this.shown === target) return;
    const d = target - this.shown, step = Math.sign(d) * Math.max(1, Math.abs(d) * Math.min(1, dt * 9));
    this.shown = Math.abs(d) <= Math.abs(step) ? target : Math.round(this.shown + step);
    this.el.balance.textContent = fmt(this.shown);
  }

  target(o) {
    if (o === this.targetObj) return; this.targetObj = o;
    const t = this.el.target;
    if (!o) { t.classList.add('off'); return; }
    const tier = TIERS[o.tier], stake = BET_STEPS[save.bet] * o.stakeMult;
    t.classList.remove('off'); t.classList.toggle('locked', o.locked);
    t.children[0].style.background = o.locked ? '#8591aa' : tier.color; t.children[1].textContent = o.name;
    t.children[2].innerHTML = o.locked ? '🔒 Unlock in shop' : `Stake <u>${fmt(stake)}</u> · up to <u>${maxMult(tier)}×</u>`;
  }

  winPill(payout, mult) {
    const p = this.el.pill; p.children[1].textContent = fmt(payout); p.children[2].textContent = mult + '×';
    p.classList.add('on'); clearTimeout(this.pillT); this.pillT = setTimeout(() => p.classList.remove('on'), 2200);
  }

  banner(title, sub) {
    const b = this.el.banner; b.children[0].textContent = title; b.children[1].textContent = sub;
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  }

  toast(html, cls = '', ms = 3600) {
    const t = document.createElement('div'); t.className = 'toast ' + cls; t.innerHTML = html; t.style.animationDuration = ms + 'ms';
    this.el.toasts.appendChild(t); setTimeout(() => t.remove(), ms);
    while (this.el.toasts.children.length > 3) this.el.toasts.firstChild.remove();
  }
  warn(key, html, ms = 2600) { // throttled warning toast
    const now = performance.now(); this.warned = this.warned || {};
    if (now - (this.warned[key] || 0) < ms + 400) return false; this.warned[key] = now; this.toast(html, 'warn', ms); return true;
  }
  achievement(a) {
    this.toast(`<span class="emo">${a.icon}</span><div><small>ACHIEVEMENT UNLOCKED</small><b>${a.name}</b></div><span class="rw">+${a.reward}<i class="ico nut"></i></span>`, 'ach', 4200);
    this.setScrap(true); this.newGoals = (this.newGoals || 0) + 1; this.el.dot.textContent = this.newGoals; this.el.dot.classList.add('on');
    if (this.panel === 'goals') this.render();
  }

  hint(html) { this.el.hint.innerHTML = html; this.el.hint.classList.remove('off'); clearTimeout(this.hintT); this.hintT = setTimeout(() => this.el.hint.classList.add('off'), 9000); }

  setMode(mode) {
    document.body.classList.toggle('menu', mode === 'menu');
    $('#menu').classList.toggle('hidden', mode !== 'menu'); $('#hud').classList.remove('hidden');
  }

  // ------------------------------------------------------------ big win
  bigStart(label, mult) {
    const b = this.el.big; b.classList.remove('hidden', 'done'); b.style.setProperty('--g', 0);
    b.querySelector('.label').textContent = label; b.querySelector('.mult').textContent = `${mult}× MULTIPLIER`; b.querySelector('.amount b').textContent = fmt(0);
    const l = b.querySelector('.label'); l.style.animation = 'none'; void l.offsetWidth; l.style.animation = '';
  }
  bigUpdate(amount, p) { const b = this.el.big; b.style.setProperty('--g', p.toFixed(3)); b.querySelector('.amount b').textContent = fmt(amount); }
  bigDone() { this.el.big.classList.add('done'); }
  bigEnd() { this.el.big.classList.add('hidden'); }

  // ------------------------------------------------------------ panels
  open(name) { this.panel = name; this.el.panel.classList.remove('hidden'); this.game.paused = true; if (name === 'goals') { this.newGoals = 0; this.el.dot.classList.remove('on'); } this.render(); }
  close() { this.panel = null; this.el.panel.classList.add('hidden'); this.game.paused = false; }

  render() {
    const p = this.el.panel, title = p.querySelector('h2'), nav = p.querySelector('nav'), body = p.querySelector('.body');
    this.setScrap();
    if (this.panel === 'shop') {
      title.textContent = 'Scrap Shop';
      nav.innerHTML = CATEGORIES.map((c) => `<button data-act="tab" data-id="${c.id}" class="${c.id === this.tab ? 'on' : ''}">${c.name}</button>`).join('');
      const cat = CATEGORIES.find((c) => c.id === this.tab);
      body.innerHTML = `<p class="note">Scrap is earned from wrecking and achievements. It has no cash value and only buys looks and new areas — nothing here changes your odds.</p><div class="grid">` + cat.items.map((it) => {
        const owned = cat.slot ? save.owned[it.id] : save.areas[it.id], eq = cat.slot && save.equip[cat.slot] === it.id;
        const sw = cat.id === 'balls' ? `<div class="swatch" style="background:radial-gradient(circle at 34% 30%, ${it.b}, ${it.a} 62%)"></div>`
          : cat.id === 'paints' ? `<div class="swatch sq" style="background:${hex(it.color)}"></div>`
          : cat.id === 'trails' ? `<div class="swatch wide" style="background:${it.colors ? `linear-gradient(90deg, ${it.colors.map(hex).join(',')})` : '#e3eaf6'}">${it.colors ? '' : '∅'}</div>`
          : `<div class="swatch wide" style="background:${hex(it.color)}">${owned ? '🗺️' : '🔒'}</div>`;
        const btn = eq ? `<button class="btn green" disabled>Equipped</button>` : owned ? (cat.slot ? `<button class="btn" data-act="item" data-cat="${cat.id}" data-id="${it.id}">Equip</button>` : `<button class="btn green" disabled>Unlocked</button>`)
          : `<button class="btn yellow" data-act="item" data-cat="${cat.id}" data-id="${it.id}" ${save.scrap < it.price ? 'disabled' : ''}><i class="ico nut"></i>${it.price}</button>`;
        return `<div class="card ${eq ? 'equipped' : ''}">${sw}<b>${it.name}</b>${it.desc ? `<p>${it.desc}</p>` : ''}${btn}</div>`;
      }).join('') + '</div>';
    } else if (this.panel === 'goals') {
      title.textContent = 'Achievements'; nav.innerHTML = '';
      const s = save.stats, done = ACHIEVEMENTS.filter((a) => save.done[a.id]).length;
      const list = [...ACHIEVEMENTS].sort((a, b) => (save.done[a.id] ? 1 : 0) - (save.done[b.id] ? 1 : 0));
      body.innerHTML = `<div class="stats"><div><small>COMPLETED</small><b>${done} / ${ACHIEVEMENTS.length}</b></div><div><small>WRECKS</small><b>${s.wrecks.toLocaleString()}</b></div><div><small>DISTANCE</small><b>${(s.distance / 1609).toFixed(2)} mi</b></div><div><small>BEST HIT</small><b>${s.bestMult}×</b></div></div>` +
        list.map((a) => {
          const d = save.done[a.id], v = Math.min(a.goal, save.ach[a.id] || 0);
          const txt = a.unit === 'mi' ? `${(v / 1609).toFixed(1)} / ${(a.goal / 1609).toFixed(1)} mi` : `${v} / ${a.goal}`;
          return `<div class="ach ${d ? 'done' : ''}"><span class="emo">${a.icon}</span><div class="mid"><b>${a.name}</b><span>${a.desc}${d || a.goal === 1 ? '' : ' · ' + txt}</span>${d ? '' : `<div class="prog"><i style="width:${(v / a.goal) * 100}%"></i></div>`}</div><span class="rw">${d ? '✓' : '+' + a.reward}<i class="ico nut"></i></span></div>`;
        }).join('');
    } else {
      title.textContent = 'How it pays'; nav.innerHTML = '';
      const pct = (TARGET_RTP * 100).toFixed(0);
      const what = { pocket: 'Benches, lampposts, trees, cars…', green: 'Green buildings', blue: 'Blue buildings', purple: 'Purple buildings (glowing)', gold: 'Golden landmarks (light beam)' };
      body.innerHTML = `<p class="note"><b>Every wreck is its own bet.</b> The result is drawn the instant the ball connects — the physics is just the show. Colour sets the risk, size sets the stake, and <b>every object returns the same ${pct}% on average (RTP)</b>. Shop items and achievements never change the odds.<br><br>
        Stake = base bet × size: street stuff ×${STAKE.propS}–${STAKE.propL} · small ×${STAKE.S} · medium ×${STAKE.M} · large ×${STAKE.L} · landmark ×${STAKE.landmark}. Wins pay stake × multiplier.<br><br>
        This build uses <b>demo credits only</b> — no real money can be deposited, won or withdrawn.</p>` +
        Object.values(TIERS).map((t) => `<div class="tier" style="--c:${t.color}"><h3>${t.label}<small>${what[t.key]}</small></h3><span class="note">Wins ${(hitRate(t) * 100).toFixed(1)}% of the time · top prize ${maxMult(t)}× · RTP ${pct}%</span>
          <div class="rows">${t.table.map(([m, pr]) => `<span><b>${m}×</b>${pr >= 0.01 ? (pr * 100).toFixed(1) + '%' : '1 in ' + Math.round(1 / pr).toLocaleString()}</span>`).join('')}</div></div>`).join('') +
        `<p class="note">Controls — move: WASD / arrows follow the roads (W is up-right), or use the left stick / drag on touch. Swing the ball: Q &amp; E (or J &amp; L), the on-screen ⟲ ⟳ buttons, or right stick / bumpers on a controller. Swing faster to hit harder: buildings need a real wallop.</p>`;
    }
  }

  item(catId, id) {
    const g = this.game, cat = CATEGORIES.find((c) => c.id === catId), it = cat.items.find((i) => i.id === id);
    const owned = cat.slot ? save.owned[id] : save.areas[id];
    if (!owned) {
      if (save.scrap < it.price) { g.audio.deny(); return; }
      save.scrap -= it.price; if (cat.slot) save.owned[id] = 1; else save.areas[id] = 1;
      g.audio.buy();
      if (!cat.slot) { g.city.refresh(); this.toast(`<span class="emo">🗺️</span><div><small>NEW AREA</small><b>${it.name} unlocked!</b></div>`, 'ach'); }
    } else g.audio.click();
    if (cat.slot) { save.equip[cat.slot] = id; g.applyCosmetics(); }
    persist(); this.render();
  }
}
