// The "Birds" window: who is out, names, the words each bird knows, and its scream.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = window.birds;
  let st = null;
  let tab = 'grey';

  function portrait(canvas, id, px) {
    const d = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    canvas.width = Math.round(px * d);
    canvas.height = Math.round(px * d);
    const g = canvas.getContext('2d');
    const sp = K.SPECIES[id];
    const k = (px / 128) * d;                  // 128 units from the top of the head to a little below the feet
    K.setBirdScale(k, id);
    g.setTransform(k, 0, 0, k, (px * d) / 2 - 4 * k, 110 * k);
    const pose = K.poseDefaults();
    K.drawBird(g, pose, id);
    void sp;
  }

  function render() {
    if (!st) return;
    if (!st.birds[tab]) tab = st.species[0].id;
    const tabs = $('tabs');
    if (tabs.children.length !== st.species.length) {
      tabs.textContent = '';
      for (const sp of st.species) {
        const b = document.createElement('button');
        b.dataset.id = sp.id;
        const c = document.createElement('canvas');
        const dot = document.createElement('i'); dot.className = 'dot';
        const t = document.createElement('span');
        b.append(c, t, dot);
        b.addEventListener('click', () => { tab = sp.id; api.tab(tab); render(); });
        tabs.appendChild(b);
        portrait(c, sp.id, 52);
      }
    }
    for (const b of tabs.children) {
      const id = b.dataset.id;
      b.classList.toggle('on', id === tab);
      b.classList.toggle('out', st.flock.includes(id));
      b.querySelector('span').textContent = st.birds[id].name;
      b.title = st.species.find((s) => s.id === id).label + (st.flock.includes(id) ? ' — out now' : '');
    }
    const bird = st.birds[tab];
    const sp = st.species.find((s) => s.id === tab);
    if ($('portrait').dataset.id !== tab) { $('portrait').dataset.id = tab; portrait($('portrait'), tab, 84); }
    $('kind').textContent = sp.label;
    $('out').checked = st.flock.includes(tab);
    if (document.activeElement !== $('name')) $('name').value = bird.name;

    const ul = $('list');
    ul.textContent = '';
    if (!bird.words.length) {
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'No words yet — this bird only chirps.';
      ul.appendChild(li);
    }
    for (const w of bird.words) {
      const li = document.createElement('li');
      const t = document.createElement('span'); t.className = 'w'; t.textContent = w.text; t.dir = 'auto';
      const x = document.createElement('button'); x.className = 'ghost'; x.textContent = '×'; x.title = 'Remove';
      x.addEventListener('click', async () => { st = await api.removeWord(tab, w.text); render(); });
      // the sound that goes with the word: none, one of this bird's own recordings, or a new file
      const sel = document.createElement('select'); sel.className = 'snd'; sel.title = 'A sound to play when the bird says this word';
      const opt = (v, label) => { const o = document.createElement('option'); o.value = v; o.textContent = label; sel.appendChild(o); return o; };
      opt('', 'No sound');
      (st.calls[tab] || []).forEach((c, i) => { if (c.mine) opt(String(i), '♪ ' + c.label).selected = c.name === w.sound; });
      opt('new', 'Upload a sound…');
      sel.addEventListener('change', async () => {
        const v = sel.value;
        st = await api.wordSound(tab, w.text, v === 'new' ? 'new' : v === '' ? null : +v) || st;
        render();
      });
      li.append(t, sel, x);
      ul.appendChild(li);
    }

    const cl = $('calls');
    cl.textContent = '';
    const list = st.calls[tab] || [];
    const row = (value, label, credit, index) => {
      const li = document.createElement('li');
      const r = document.createElement('input'); r.type = 'radio'; r.name = 'call';
      r.checked = bird.call === value || (value === 'none' && !list.length);
      const t = document.createElement('span'); t.className = 'w'; t.textContent = label;
      if (credit) { const s = document.createElement('small'); s.textContent = credit; s.title = credit; t.appendChild(s); }
      li.append(r, t);
      if (index !== undefined) {
        const p = document.createElement('button'); p.className = 'soft'; p.textContent = '▶ Play';
        p.addEventListener('click', (e) => { e.stopPropagation(); api.hear(tab, index); });
        li.appendChild(p);
        if (list[index].mine) {
          const x = document.createElement('button'); x.className = 'ghost'; x.textContent = '×'; x.title = 'Remove this recording';
          x.addEventListener('click', async (e) => { e.stopPropagation(); st = await api.removeCall(tab, index) || st; render(); });
          li.appendChild(x);
        }
      }
      li.addEventListener('click', async () => { st = await api.setCall(tab, value); render(); });
      cl.appendChild(li);
    };
    if (list.length) row('mix', 'Mix them up', 'a different recording each time');
    list.forEach((c, i) => row(i, c.label, c.credit, i));
    row('none', 'Cartoon squawk', 'made by the app, not a recording');

    $('screams').value = st.screams || 'rare';
    $('showWords').checked = st.words !== false;
  }

  async function addWord() {
    const v = $('word').value.trim();
    if (!v) return;
    $('word').value = '';
    st = await api.addWord(tab, v);
    render();
    $('word').focus();
  }
  async function rename() {
    const v = $('name').value.trim();
    if (!v || !st || v === st.birds[tab].name) return;
    st = await api.rename(tab, v);
    $('name').blur();
    render();
  }
  $('addCall').addEventListener('click', async () => { st = await api.addCall(tab) || st; render(); });
  $('add').addEventListener('click', addWord);
  $('word').addEventListener('keydown', (e) => { if (e.key === 'Enter') addWord(); });
  $('rename').addEventListener('click', rename);
  $('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') rename(); });
  $('out').addEventListener('change', async (e) => { st = await api.setFlock(tab, e.target.checked); render(); });
  $('screams').addEventListener('change', async (e) => { st = await api.setting('screams', e.target.value); render(); });
  $('showWords').addEventListener('change', async (e) => { st = await api.setting('words', e.target.checked); render(); });
  api.onState((s) => { if (s) { const first = !st; st = s; if (first || s.tab !== tab) tab = s.tab || tab; render(); } });
  api.get().then((s) => { if (s) { st = s; tab = s.tab || 'grey'; render(); } });
})();
