// Stand-in for the preload bridges so the Birds and Timer windows can be looked at in a plain browser (see tools/panels.sh).
(function () {
  const sp = [['grey', 'African grey', 'Mido'], ['quaker', 'Blue quaker', 'Bosaynet'], ['quaker2', 'Blue quaker', 'Bassant'], ['quaker3', 'Blue quaker', 'Bolbol'],
    ['quaker4', 'Blue quaker', 'Bassanta'], ['ringneck', 'Blue ringneck', 'Mar3y'], ['ringneck2', 'Baby blue ringneck', 'Baby Mar3y'],
    ['senegal', 'Senegal parrot', 'Felfel'], ['conure', 'Pineapple conure', 'Koko and S']];
  const tab = new URLSearchParams(location.search).get('tab') || 'grey';
  const st = {
    species: sp.map(([id, label]) => ({ id, label })),
    birds: Object.fromEntries(sp.map(([id, , name]) => [id, { name, words: [{ text: 'Hello' }, { text: name }, { text: 'صباح الخير' }, { text: 'Good morning' }, { text: 'Pretty bird' }], call: id === 'grey' ? 1 : 'mix' }])),
    flock: ['grey', 'quaker'], tab, screams: 'rare', words: true,
    calls: Object.fromEntries(sp.map(([id]) => [id, [
      { file: 'a.ogg', label: 'Contact call', dur: 1.2, gain: 1, credit: 'Recording: A. Recordist, CC BY-SA 4.0 (Wikimedia Commons)' },
      { file: 'b.ogg', label: 'Alarm scream', dur: 1.5, gain: 1, credit: 'Recording: B. Listener, CC BY 4.0 (xeno-canto XC123456)' },
      { file: 'c.ogg', label: 'Flock chatter', dur: 2.0, gain: 1, credit: 'Recording: C. Someone, CC0' }]])),
  };
  const ok = () => Promise.resolve(st);
  window.birds = { get: ok, tab: ok, rename: ok, addWord: ok, removeWord: ok, setCall: ok, hear: ok, setFlock: ok, setting: ok, onState() {} };
  const ts = {
    timer: { until: Date.now() + 754000, minutes: 15, text: 'Tea is ready!' }, quiet: { until: Date.now() + 1500000, why: 'pomodoro' },
    pomo: { phase: 'focus', until: Date.now() + 1500000, round: 2, focus: 25, rest: 5 },
    settings: { timerRepeat: true, timerText: 'Tea is ready!', quietAnnounce: true, quietHours: true, quietFrom: '23:00', quietTo: '07:00', pomoFocus: 25, pomoBreak: 5 },
  };
  const tk = () => Promise.resolve(ts);
  window.timers = { get: tk, run: tk, onState() {} };
})();
