// Short, soft sounds made in the browser (no audio files): one for adding something, one for ticking a task off.
// Turn them off in the To-do tab; the choice is kept on this phone.
let ctx = null;
const KEY = 'maya.sounds';
export const soundsOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const setSounds = (on) => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ } };

function play(notes, { type = 'sine', vol = 0.16, len = 0.32 } = {}) {
  if (!soundsOn()) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    for (const [hz, at] of notes) {
      const o = ctx.createOscillator(); const g = ctx.createGain(); const t = ctx.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.05);
    }
  } catch { /* no sound on this machine */ }
}
/** A rising three-note chime. */
export const soundAdd = () => play([[659.25, 0], [880, 0.08], [1318.5, 0.16]]);
/** A bright two-note "done". */
export const soundDone = () => play([[783.99, 0], [1567.98, 0.07]], { type: 'triangle', vol: 0.2, len: 0.28 });
