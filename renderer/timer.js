// The "Timer and quiet time" window.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = window.timers;
  let st = null;
  let filled = false;

  const left = (until) => {
    const s = Math.max(0, Math.round((until - Date.now()) / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  };
  function status(id, text) {
    const e = $(id);
    e.hidden = !text;
    if (text) e.querySelector('span').textContent = text;
  }
  function render() {
    if (!st) return;
    const s = st.settings;
    if (!filled) {
      filled = true;
      if (s.timerText && s.timerText !== "Time's up!") $('tText').value = s.timerText;
      $('pFocus').value = s.pomoFocus || 25;
      $('pBreak').value = s.pomoBreak || 5;
      $('hFrom').value = s.quietFrom || '23:00';
      $('hTo').value = s.quietTo || '07:00';
    }
    $('tRepeat').checked = !!s.timerRepeat;
    $('qAnnounce').checked = s.quietAnnounce !== false;
    $('hOn').checked = !!s.quietHours;
    status('tStatus', st.timer ? `${left(st.timer.until)} left — “${st.timer.text}”` : '');
    const q = st.quiet;
    const why = q && q.why === 'hours' ? 'quiet hours, ' : '';
    status('qStatus', q && !st.pomo ? (q.open ? 'Quiet until you end it' : `Quiet — ${why}${left(q.until)} left`) : '');
    status('pStatus', st.pomo ? `${st.pomo.phase === 'focus' ? 'Focus' : 'Break'} — ${left(st.pomo.until)} left, round ${st.pomo.round}` : '');
  }
  const run = async (...a) => { const r = await api.run(...a); if (r) st = r; render(); };
  const num = (id) => Math.round(+$(id).value) || 0;

  for (const m of [5, 10, 15, 20, 25, 30, 45, 60, 90]) {
    const b = document.createElement('button');
    b.className = 'soft';
    b.textContent = m;
    b.title = m + ' minutes';
    b.addEventListener('click', () => { $('tMin').value = m; });
    $('tChips').appendChild(b);
  }
  $('tStart').addEventListener('click', () => { if (num('tMin') >= 1) run('timer', num('tMin'), $('tText').value); });
  $('tCancel').addEventListener('click', () => run('cancelTimer'));
  $('tRepeat').addEventListener('change', (e) => run('set', 'timerRepeat', e.target.checked));
  $('qStart').addEventListener('click', () => { if (num('qMin') >= 1) run('quiet', num('qMin')); });
  $('qOpen').addEventListener('click', () => run('quiet', 0));
  $('qEnd').addEventListener('click', () => run('endQuiet'));
  $('qAnnounce').addEventListener('change', (e) => run('set', 'quietAnnounce', e.target.checked));
  $('pStart').addEventListener('click', () => run('pomodoro', num('pFocus'), num('pBreak')));
  $('pStop').addEventListener('click', () => run('stopPomodoro'));
  $('hOn').addEventListener('change', (e) => run('set', 'quietHours', e.target.checked));
  $('hFrom').addEventListener('change', (e) => run('set', 'quietFrom', e.target.value));
  $('hTo').addEventListener('change', (e) => run('set', 'quietTo', e.target.value));
  for (const id of ['tMin', 'tText']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') $('tStart').click(); });

  api.onState((s) => { if (s) { st = s; render(); } });
  api.get().then((s) => { if (s) { st = s; render(); } });
  setInterval(render, 500);
})();
