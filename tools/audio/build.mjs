// Synthesises the original soundtrack and sound effects into public/assets/audio.
// Music ships as Ogg (Opus) with an MP3 fallback; effects ship as WAV. Requires ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SR = 48000, TAU = Math.PI * 2;
const OUT = 'public/assets/audio';
mkdirSync(`${OUT}/music`, { recursive: true });
mkdirSync(`${OUT}/sfx`, { recursive: true });

let seed = 1;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const freq = (n) => 440 * 2 ** ((NOTE[n.slice(0, -1)] + (Number(n.slice(-1)) + 1) * 12 - 69) / 12);

function wav(file, L, R = L, sr = SR) {
  const b = Buffer.alloc(44 + L.length * 4);
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(L.length * 4, 40);
  for (let i = 0; i < L.length; i++) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  writeFileSync(file, b);
}

/** Loop buffer: anything ringing past the end wraps to the start, so the loop has no seam. */
class Song {
  constructor(bpm, beats) { this.beat = 60 / bpm; this.n = Math.round(beats * this.beat * SR); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); }
  add(at, dur, pan, fn) {
    const s = Math.round(at * this.beat * SR), len = Math.round(dur * SR);
    const l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < len; i++) { const v = fn(i / SR, i / len), k = (s + i) % this.n; this.L[k] += v * l; this.R[k] += v * r; }
  }
  harp(at, n, g = 0.2, pan = 0) { const f = freq(n); this.add(at, 2.2, pan, (t) => g * Math.exp(-t * 2.6) * Math.min(1, t * 400) * (Math.sin(TAU * f * t) + 0.45 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 3) + 0.2 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 6))); }
  flute(at, n, beats, g = 0.16, pan = 0.15) {
    const f = freq(n), d = beats * this.beat;
    this.add(at, d + 0.25, pan, (t) => {
      const e = Math.min(1, t / 0.07) * Math.min(1, Math.max(0, (d + 0.25 - t) / 0.25));
      const ph = TAU * f * t + Math.min(1, t * 1.5) * 0.09 * Math.sin(TAU * 5.2 * t) * f / 100;
      return g * e * (Math.sin(ph) + 0.28 * Math.sin(2 * ph) + 0.1 * Math.sin(3 * ph) + (rnd() - 0.5) * 0.05);
    });
  }
  pad(at, notes, beats, g = 0.05, bright = 4) {
    const d = beats * this.beat;
    notes.forEach((n, i) => [-0.5, 0.5].forEach((p) => {
      const f = freq(n) * (1 + p * 0.005);
      this.add(at, d + 0.9, p, (t) => {
        const e = Math.min(1, t / 0.6) * Math.min(1, Math.max(0, (d + 0.9 - t) / 0.9));
        let v = 0; for (let h = 1; h <= bright; h++) v += Math.sin(TAU * f * h * t + i) / (h * h * 0.8);
        return v * e * g;
      });
    }));
  }
  string(at, n, beats, g = 0.09, pan = -0.25) {
    const f = freq(n), d = beats * this.beat;
    this.add(at, d, pan, (t, u) => { let v = 0; for (let h = 1; h <= 9; h++) v += Math.sin(TAU * f * h * t) / h * Math.exp(-h * t * 1.4); return v * g * Math.min(1, t * 90) * (1 - u) ** 0.7; });
  }
  brass(at, n, beats, g = 0.09, pan = 0.2) {
    const f = freq(n), d = beats * this.beat;
    this.add(at, d + 0.15, pan, (t) => { const e = Math.min(1, t / 0.06) * Math.min(1, Math.max(0, (d + 0.15 - t) / 0.15)); let v = 0; for (let h = 1; h <= 8; h++) v += Math.sin(TAU * f * h * t) / h ** (1.9 - e * 0.8); return v * e * g; });
  }
  drum(at, g = 0.5, base = 62) { this.add(at, 0.7, 0, (t) => g * Math.exp(-t * 7) * Math.sin(TAU * (base * t + 9 * (1 - Math.exp(-t * 28)))) + g * 0.25 * (rnd() - 0.5) * Math.exp(-t * 60)); }
  tick(at, g = 0.05, pan = 0.4) { let p = 0; this.add(at, 0.09, pan, (t) => { const n = rnd() - 0.5, v = n - p; p = n; return v * g * Math.exp(-t * 55); }); }
  /** Stereo comb/all-pass reverb, run twice so the tail also wraps around the loop. */
  reverb(wet) {
    [this.L, this.R].forEach((buf, ch) => {
      const combs = [1557, 1617, 1491, 1422, 1277].map((d) => ({ b: new Float32Array(Math.round(d * 1.3) + ch * 23), i: 0, z: 0 }));
      const aps = [225, 556].map((d) => ({ b: new Float32Array(d + ch * 7), i: 0 }));
      const dry = buf.slice();
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < this.n; i++) {
        let s = 0;
        for (const c of combs) { const o = c.b[c.i]; c.z = o * 0.7 + c.z * 0.3; c.b[c.i] = dry[i] * 0.2 + c.z * 0.84; c.i = (c.i + 1) % c.b.length; s += o; }
        for (const a of aps) { const o = a.b[a.i]; const v = s + o * 0.5; a.b[a.i] = v; a.i = (a.i + 1) % a.b.length; s = o - v * 0.5; }
        if (pass) buf[i] = dry[i] + s * wet;
      }
    });
  }
  save(name, tmp, peak = 0.7) {
    this.reverb(0.42);
    let m = 0; for (let i = 0; i < this.n; i++) m = Math.max(m, Math.abs(this.L[i]), Math.abs(this.R[i]));
    for (const b of [this.L, this.R]) for (let i = 0; i < this.n; i++) b[i] *= peak / m;
    const w = join(tmp, `${name}.wav`); wav(w, this.L, this.R);
    const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', w, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', ...a]);
    ff('-c:a', 'libopus', '-b:a', '80k', `${OUT}/music/${name}.ogg`);
    ff('-c:a', 'libmp3lame', '-b:a', '112k', `${OUT}/music/${name}.mp3`);
  }
}

function title() {
  const s = new Song(84, 64);
  const ch = [['D3', 'A3', 'D4', 'F4'], ['A#2', 'F3', 'A#3', 'D4'], ['F3', 'C4', 'F4', 'A4'], ['C3', 'G3', 'C4', 'E4'], ['D3', 'A3', 'D4', 'F4'], ['G2', 'D3', 'A#3', 'D4'], ['A#2', 'F3', 'A#3', 'D4'], ['A2', 'E3', 'A3', 'C#4']];
  for (let bar = 0; bar < 16; bar++) {
    const c = ch[bar % 8], up = (n) => n.slice(0, -1) + (Number(n.slice(-1)) + 1);
    s.pad(bar * 4, c, 4, 0.034);
    [c[0], c[1], c[2], c[3], up(c[1]), c[3], c[2], c[1]].forEach((n, i) => s.harp(bar * 4 + i / 2, n, i ? 0.13 : 0.2, i / 7 - 0.5));
    if (bar >= 8) { s.string(bar * 4, c[0], 2, 0.07); s.string(bar * 4 + 2, c[1], 2, 0.05); }
  }
  const mel = [[0, 'A4', 1.5], [1.5, 'D5', 0.5], [2, 'F5', 2], [4, 'E5', 1], [5, 'D5', 1], [6, 'A#4', 2], [8, 'C5', 1.5], [9.5, 'D5', 0.5], [10, 'A4', 2], [12, 'G4', 1], [13, 'A4', 1], [14, 'E5', 2],
    [16, 'F5', 1.5], [17.5, 'E5', 0.5], [18, 'D5', 2], [20, 'A#4', 1], [21, 'D5', 1], [22, 'G5', 2], [24, 'F5', 1.5], [25.5, 'E5', 0.5], [26, 'D5', 2], [28, 'C#5', 3.5]];
  mel.forEach(([a, n, d]) => { s.flute(a, n, d, 0.13); s.flute(a + 32, n, d, 0.13); });
  return s;
}
function prologue() {
  const s = new Song(116, 64);
  const roots = ['D', 'D', 'A#', 'A#', 'G', 'G', 'A', 'A'];
  const triad = { D: ['D3', 'F3', 'A3'], 'A#': ['A#2', 'D3', 'F3'], G: ['G2', 'A#2', 'D3'], A: ['A2', 'C#3', 'E3'] };
  for (let bar = 0; bar < 16; bar++) {
    const r = roots[bar % 8], t = triad[r];
    s.pad(bar * 4, t, 4, 0.05, 6);
    for (let i = 0; i < 8; i++) s.string(bar * 4 + i / 2, i % 4 === 3 ? t[1] : i % 2 ? t[2] : t[0], 0.5, i % 4 ? 0.1 : 0.16, -0.3);
    s.drum(bar * 4, 0.6); s.drum(bar * 4 + 1.5, 0.35); s.drum(bar * 4 + 2, 0.5); s.drum(bar * 4 + 3.5, 0.3, 80);
    if (bar % 4 === 3) for (let i = 0; i < 4; i++) s.drum(bar * 4 + 3 + i / 4, 0.3 + i * 0.07, 90);
    for (let i = 0; i < 8; i++) s.tick(bar * 4 + i / 2, i % 2 ? 0.16 : 0.09);
  }
  const mel = [[0, 'D4', 3], [3, 'E4', 1], [4, 'F4', 3], [7, 'E4', 1], [8, 'D4', 2], [10, 'A#3', 2], [12, 'F4', 4], [16, 'G4', 3], [19, 'F4', 1], [20, 'D4', 4], [24, 'E4', 2], [26, 'C#4', 2], [28, 'A3', 4]];
  mel.forEach(([a, n, d]) => { s.brass(a, n, d, 0.075); s.brass(a + 32, n, d, 0.075); s.brass(a + 32, n.slice(0, -1) + (Number(n.slice(-1)) + 1), d, 0.04, -0.2); });
  return s;
}

function battle() {
  const s = new Song(152, 64);
  const roots = ['A', 'A', 'F', 'G', 'A', 'A', 'D', 'E'];
  const triad = { A: ['A2', 'C3', 'E3'], F: ['F2', 'A2', 'C3'], G: ['G2', 'B2', 'D3'], D: ['D3', 'F3', 'A3'], E: ['E2', 'G#2', 'B2'] };
  for (let bar = 0; bar < 16; bar++) {
    const t = triad[roots[bar % 8]];
    s.pad(bar * 4, t, 4, 0.028, 5);
    for (let i = 0; i < 8; i++) { s.string(bar * 4 + i / 2, t[[0, 0, 2, 0, 1, 0, 2, 1][i]], 0.45, i % 2 ? 0.12 : 0.17, -0.2); s.tick(bar * 4 + i / 2, i % 2 ? 0.2 : 0.1); }
    s.drum(bar * 4, 0.6); s.drum(bar * 4 + 1, 0.35, 120); s.drum(bar * 4 + 2, 0.55); s.drum(bar * 4 + 2.5, 0.4); s.drum(bar * 4 + 3, 0.38, 120);
  }
  const mel = [[0, 'E4', 1.5], [1.5, 'A4', 0.5], [2, 'C5', 1], [3, 'B4', 1], [4, 'A4', 2], [6, 'E4', 1], [7, 'G4', 1], [8, 'F4', 1.5], [9.5, 'A4', 0.5], [10, 'C5', 2], [12, 'B4', 1.5], [13.5, 'G4', 0.5], [14, 'D5', 2],
    [16, 'E5', 1.5], [17.5, 'D5', 0.5], [18, 'C5', 1], [19, 'B4', 1], [20, 'A4', 3], [24, 'D5', 1], [25, 'C5', 1], [26, 'A4', 1], [27, 'F4', 1], [28, 'E4', 1], [29, 'G#4', 1], [30, 'B4', 2]];
  mel.forEach(([a, n, d]) => { s.brass(a, n, d, 0.07); s.brass(a + 32, n, d, 0.06); s.flute(a + 32, n, d, 0.08); });
  return s;
}
function victory() {
  const s = new Song(120, 32);
  const ch = [['D3', 'A3', 'D4', 'F#4'], ['G3', 'B3', 'D4', 'G4'], ['A2', 'E3', 'A3', 'C#4'], ['D3', 'A3', 'D4', 'F#4']];
  for (let bar = 0; bar < 8; bar++) { const c = ch[bar % 4]; s.pad(bar * 4, c, 4, 0.03); [0, 1, 2, 3, 2, 1, 2, 3].forEach((k, i) => s.harp(bar * 4 + i / 2, c[k], 0.14, i / 7 - 0.5)); s.drum(bar * 4, 0.3); s.drum(bar * 4 + 2, 0.2, 90); }
  [[0, 'D5', 0.5], [0.5, 'D5', 0.5], [1, 'D5', 0.5], [1.5, 'F#5', 2.5], [4, 'G5', 1], [5, 'F#5', 1], [6, 'D5', 2], [8, 'E5', 1.5], [9.5, 'F#5', 0.5], [10, 'E5', 2], [12, 'D5', 3.5]].forEach(([a, n, d]) => { s.flute(a, n, d, 0.13); s.flute(a + 16, n, d, 0.11); s.brass(a, n, d, 0.03); });
  return s;
}

/** Hushed woodland theme in E minor pentatonic, with bird-like echoes. */
function forest() {
  const s = new Song(76, 64);
  const ch = [['E3', 'B3', 'E4', 'G4'], ['C3', 'G3', 'C4', 'E4'], ['D3', 'A3', 'D4', 'F#4'], ['B2', 'F#3', 'B3', 'D4'], ['E3', 'B3', 'E4', 'G4'], ['A2', 'E3', 'A3', 'C4'], ['C3', 'G3', 'C4', 'E4'], ['B2', 'F#3', 'B3', 'D#4']];
  for (let bar = 0; bar < 16; bar++) {
    const c = ch[bar % 8];
    s.pad(bar * 4, c.slice(0, 3), 4, 0.03, 3);
    [0, 2, 1, 3, 2, 3].forEach((k, i) => s.harp(bar * 4 + [0, 0.75, 1.5, 2, 2.75, 3.5][i], c[k], 0.13, i / 4 - 0.6));
    if (bar % 2) s.drum(bar * 4 + 2, 0.16, 74);
    s.tick(bar * 4 + 3, 0.12); s.tick(bar * 4 + 3.5, 0.07, -0.5);
  }
  const mel = [[0, 'B4', 2], [2, 'G4', 1], [3, 'A4', 1], [4, 'G4', 3], [8, 'F#4', 1.5], [9.5, 'A4', 0.5], [10, 'D5', 2], [12, 'B4', 3], [16, 'E5', 2], [18, 'D5', 1], [19, 'B4', 1], [20, 'C5', 2], [22, 'A4', 2], [24, 'G4', 1.5], [25.5, 'A4', 0.5], [26, 'B4', 2], [28, 'F#4', 3]];
  mel.forEach(([a, n, d]) => { s.flute(a, n, d, 0.12); s.flute(a + 32, n, d, 0.1, -0.2); });
  for (const [a, n] of [[7, 'E6'], [7.25, 'G6'], [15, 'B5'], [15.25, 'E6'], [23.5, 'G6'], [31, 'F#6'], [31.25, 'D6'], [39, 'E6'], [47, 'B5'], [55.5, 'G6'], [63, 'F#6']]) s.flute(a, n, 0.2, 0.04, a % 2 ? 0.8 : -0.8);
  return s;
}

/** Slow hymn in D major: long pads, a harp and a distant flute. */
function shrine() {
  const s = new Song(60, 32);
  const ch = [['D3', 'A3', 'D4', 'F#4'], ['B2', 'F#3', 'B3', 'D4'], ['G2', 'D3', 'G3', 'B3'], ['A2', 'E3', 'A3', 'C#4'], ['D3', 'A3', 'D4', 'F#4'], ['G2', 'D3', 'B3', 'D4'], ['E3', 'B3', 'E4', 'G4'], ['A2', 'E3', 'A3', 'C#4']];
  ch.forEach((c, bar) => { s.pad(bar * 4, c, 4, 0.04, 3); [0, 1, 2, 3, 2, 1].forEach((k, i) => s.harp(bar * 4 + i * 0.66, c[k], 0.12, i / 5 - 0.5)); });
  for (const [a, n, d] of [[0, 'F#5', 3], [3, 'E5', 1], [4, 'D5', 4], [8, 'B4', 2], [10, 'D5', 2], [12, 'C#5', 4], [16, 'A5', 3], [19, 'F#5', 1], [20, 'G5', 2], [22, 'D5', 2], [24, 'E5', 3], [27, 'G5', 1], [28, 'E5', 3]]) s.flute(a, n, d, 0.09);
  return s;
}

/** Bright walking tune in G major, with plucked strings and a light drum. */
function meadows() {
  const s = new Song(108, 64);
  const ch = [['G3', 'B3', 'D4', 'G4'], ['D3', 'A3', 'D4', 'F#4'], ['E3', 'B3', 'E4', 'G4'], ['C3', 'G3', 'C4', 'E4'], ['G3', 'B3', 'D4', 'G4'], ['C3', 'G3', 'C4', 'E4'], ['A2', 'E3', 'A3', 'C4'], ['D3', 'A3', 'D4', 'F#4']];
  for (let bar = 0; bar < 16; bar++) {
    const c = ch[bar % 8];
    s.pad(bar * 4, c.slice(0, 3), 4, 0.025, 3);
    for (const [b, k] of [[0, 0], [1, 2], [1.5, 3], [2, 1], [3, 2], [3.5, 3]]) s.string(bar * 4 + b, c[k], 0.9, 0.08);
    s.drum(bar * 4, 0.2, 70); s.drum(bar * 4 + 2.5, 0.12, 82);
    for (const b of [1, 2, 3, 3.5]) s.tick(bar * 4 + b, 0.1);
  }
  const mel = [[0, 'D5', 1], [1, 'G5', 1.5], [2.5, 'F#5', 0.5], [3, 'E5', 1], [4, 'F#5', 1], [5, 'D5', 2.5], [8, 'E5', 1], [9, 'G5', 1], [10, 'B5', 1.5], [11.5, 'A5', 0.5], [12, 'G5', 3], [16, 'B5', 1], [17, 'A5', 1], [18, 'G5', 1.5], [19.5, 'D5', 0.5], [20, 'E5', 1.5], [21.5, 'G5', 0.5], [22, 'C6', 2], [24, 'B5', 1], [25, 'A5', 1], [26, 'E5', 1.5], [27.5, 'G5', 0.5], [28, 'F#5', 3]];
  mel.forEach(([a, n, d]) => { s.flute(a, n, d, 0.12); s.harp(a + 32, n, 0.16, 0.2); s.flute(a + 32, n, d, 0.07, -0.2); });
  return s;
}

/** Homely waltz in F major for the village at peace. */
function village() {
  const s = new Song(96, 48);
  const ch = [['F3', 'A3', 'C4'], ['C3', 'G3', 'C4'], ['D3', 'A3', 'D4'], ['A#2', 'F3', 'A#3'], ['F3', 'A3', 'C4'], ['G3', 'A#3', 'D4'], ['C3', 'G3', 'C4'], ['F3', 'A3', 'C4']];
  for (let bar = 0; bar < 16; bar++) {
    const c = ch[bar % 8];
    s.pad(bar * 3, c, 3, 0.028, 3);
    s.string(bar * 3, c[0], 1, 0.1); s.string(bar * 3 + 1, c[1], 0.8, 0.06); s.string(bar * 3 + 2, c[2], 0.8, 0.06);
    s.drum(bar * 3, 0.12, 76); s.tick(bar * 3 + 1, 0.06); s.tick(bar * 3 + 2, 0.06);
  }
  const mel = [[0, 'C5', 1], [1, 'F5', 1], [2, 'A5', 1], [3, 'G5', 2], [5, 'E5', 1], [6, 'F5', 1], [7, 'D5', 2], [9, 'A#4', 1], [10, 'D5', 1], [11, 'F5', 1], [12, 'A5', 2], [14, 'C6', 1], [15, 'A#5', 1], [16, 'G5', 1], [17, 'D5', 1], [18, 'E5', 1], [19, 'G5', 1], [20, 'C5', 1], [21, 'F5', 3]];
  mel.forEach(([a, n, d]) => { s.flute(a, n, d, 0.11); s.harp(a + 24, n, 0.16, -0.2); s.flute(a + 24, n, d, 0.05, 0.2); });
  return s;
}

/** Curious plucked tune in A minor for the workbench. */
function crafting() {
  const s = new Song(120, 32);
  const ch = [['A2', 'E3', 'A3', 'C4'], ['F2', 'C3', 'F3', 'A3'], ['C3', 'G3', 'C4', 'E4'], ['G2', 'D3', 'G3', 'B3']];
  for (let bar = 0; bar < 8; bar++) {
    const c = ch[bar % 4];
    [0, 2, 1, 3, 2, 1, 3, 2].forEach((k, i) => s.string(bar * 4 + i / 2, c[k], 0.4, 0.07));
    s.drum(bar * 4, 0.16, 72); for (const b of [1, 2, 3]) s.tick(bar * 4 + b, 0.09);
  }
  for (const [a, n, d] of [[0, 'E5', 0.5], [0.5, 'A5', 0.5], [1, 'C6', 1], [2, 'B5', 0.5], [2.5, 'A5', 1.5], [4, 'F5', 0.5], [4.5, 'A5', 0.5], [5, 'C6', 1], [6, 'A5', 2], [8, 'G5', 0.5], [8.5, 'C6', 0.5], [9, 'E6', 1], [10, 'D6', 0.5], [10.5, 'C6', 1.5], [12, 'B5', 1], [13, 'G5', 1], [14, 'B5', 2]]) { s.harp(a, n, 0.2, 0.2); s.harp(a + 16, n, 0.16, -0.2); s.flute(a + 16, n, d, 0.07); }
  return s;
}

const up = (n, by = 1) => n.slice(0, -1) + (Number(n.slice(-1)) + by);
/** Repeats a melody in both halves of a 64-beat song. */
const twice = (mel, play) => mel.forEach(([a, n, d]) => { play(a, n, d, 0); play(a + 32, n, d, 1); });

/** Sluggish bog tune in C minor: low plucks, dripping harp, a hollow flute. */
function swamp() {
  const s = new Song(66, 64);
  const ch = [['C3', 'G3', 'C4', 'D#4'], ['G#2', 'D#3', 'G#3', 'C4'], ['F2', 'C3', 'G#3', 'C4'], ['G2', 'D3', 'G3', 'B3']];
  for (let bar = 0; bar < 16; bar++) {
    const c = ch[bar % 4], b = bar * 4;
    s.pad(b, c.slice(0, 3), 4, 0.034, 3); s.string(b, c[0], 1.6, 0.13, -0.3); s.string(b + 2.5, c[1], 1.2, 0.08, 0.2);
    [[0.5, 3], [1.75, 2], [3.25, 3]].forEach(([t, k], i) => s.harp(b + t, up(c[k]), 0.08, i * 0.6 - 0.6)); s.drum(b, 0.2, 52); if (bar % 2) s.drum(b + 3.5, 0.12, 60);
  }
  twice([[0, 'G4', 3], [3, 'F4', 1], [4, 'D#4', 2.5], [7, 'D4', 1], [8, 'C4', 2], [10, 'F4', 2], [12, 'D4', 3.5], [16, 'C5', 2], [18, 'B4', 1], [19, 'C5', 1], [20, 'G#4', 3], [24, 'F4', 1.5], [25.5, 'G4', 0.5], [26, 'G#4', 2], [28, 'G4', 3.5]], (a, n, d, r) => s.flute(a, n, d, 0.11, r ? 0.3 : -0.2));
  return s;
}

/** Funeral waltz in B minor with a tolling bell. */
function graveyard() {
  const s = new Song(80, 48);
  const ch = [['B2', 'F#3', 'D4'], ['G2', 'D3', 'B3'], ['E3', 'B3', 'G4'], ['F#2', 'C#3', 'A#3'], ['B2', 'F#3', 'D4'], ['E3', 'B3', 'G4'], ['F#2', 'C#3', 'A#3'], ['B2', 'F#3', 'D4']];
  for (let bar = 0; bar < 16; bar++) { const c = ch[bar % 8], b = bar * 3; s.pad(b, c, 3, 0.036, 4); s.string(b, c[0], 1.4, 0.12); s.harp(b + 1, c[1], 0.1, -0.4); s.harp(b + 2, c[2], 0.1, 0.4); if (bar % 4 === 0) for (const [n, g] of [['B3', 0.2], ['F#4', 0.1], ['D5', 0.06]]) s.harp(b, n, g, 0); }
  [[0, 'F#4', 2], [2, 'D4', 1], [3, 'G4', 3], [6, 'B4', 2], [8, 'G4', 1], [9, 'F#4', 3], [12, 'D5', 2], [14, 'C#5', 1], [15, 'B4', 2], [17, 'G4', 1], [18, 'A#4', 2], [20, 'C#5', 1], [21, 'B4', 3]].forEach(([a, n, d]) => { s.flute(a, n, d, 0.1); s.flute(a + 24, n, d, 0.07, 0.3); s.string(a + 24, n, d, 0.07, -0.3); });
  return s;
}

/** Caravan march on a Phrygian dominant scale in E. */
function desert() {
  const s = new Song(100, 64);
  const ch = [['E3', 'B3', 'E4', 'G#4'], ['E3', 'B3', 'E4', 'G#4'], ['F3', 'C4', 'F4', 'A4'], ['E3', 'B3', 'E4', 'G#4'], ['A2', 'E3', 'A3', 'C4'], ['F3', 'C4', 'F4', 'A4'], ['D3', 'A3', 'D4', 'F4'], ['E3', 'B3', 'E4', 'G#4']];
  for (let bar = 0; bar < 16; bar++) {
    const c = ch[bar % 8], b = bar * 4;
    s.pad(b, c.slice(0, 2), 4, 0.034, 5); [[0, 0], [0.75, 1], [1.5, 2], [2, 0], [2.75, 3], [3.5, 2]].forEach(([t, k]) => s.string(b + t, c[k], 0.6, 0.1));
    s.drum(b, 0.4, 66); s.drum(b + 1.5, 0.24, 110); s.drum(b + 2, 0.3, 66); s.drum(b + 3, 0.24, 110); s.drum(b + 3.5, 0.16, 130); for (let i = 0; i < 8; i++) s.tick(b + i / 2, i % 2 ? 0.12 : 0.06);
  }
  twice([[0, 'B4', 1.5], [1.5, 'C5', 0.5], [2, 'B4', 0.5], [2.5, 'A4', 0.5], [3, 'G#4', 1], [4, 'E4', 3], [8, 'F4', 1], [9, 'A4', 1], [10, 'C5', 1.5], [11.5, 'A4', 0.5], [12, 'B4', 3], [16, 'E5', 1.5], [17.5, 'D5', 0.5], [18, 'C5', 1], [19, 'B4', 1], [20, 'A4', 1], [21, 'C5', 2.5], [24, 'D5', 0.5], [24.5, 'C5', 0.5], [25, 'A4', 1], [26, 'F4', 2], [28, 'G#4', 0.5], [28.5, 'A4', 0.5], [29, 'E4', 2.5]], (a, n, d, r) => { s.flute(a, n, d, 0.12); if (r) s.string(a, up(n, -1), d, 0.08, 0.3); });
  return s;
}

/** Wide, cold theme in C# minor, with ringing harp like ice. */
function frostpeak() {
  const s = new Song(72, 64);
  const ch = [['C#3', 'G#3', 'C#4', 'E4'], ['A2', 'E3', 'A3', 'C#4'], ['E3', 'B3', 'E4', 'G#4'], ['B2', 'F#3', 'B3', 'D#4']];
  for (let bar = 0; bar < 16; bar++) { const c = ch[bar % 4], b = bar * 4; s.pad(b, c, 4, 0.036, 3); [0, 2, 3, 1, 3, 2, 3, 2].forEach((k, i) => s.harp(b + i / 2, up(c[k], i % 2 ? 2 : 1), 0.07, i / 4 - 0.9)); if (bar >= 8) { s.string(b, c[0], 2, 0.08); s.drum(b, 0.22, 54); } }
  twice([[0, 'G#4', 3], [3, 'B4', 1], [4, 'C#5', 4], [8, 'B4', 2], [10, 'G#4', 2], [12, 'F#4', 3.5], [16, 'E5', 3], [19, 'D#5', 1], [20, 'C#5', 2], [22, 'A4', 2], [24, 'B4', 2], [26, 'G#4', 1], [27, 'E4', 1], [28, 'F#4', 3.5]], (a, n, d, r) => { s.flute(a, n, d, 0.11); if (r) s.brass(a, up(n, -1), d, 0.04); });
  return s;
}

/** Sparse cave music in F# minor. Every phrase answers itself, quieter. */
function cavern() {
  const s = new Song(70, 64);
  const ch = [['F#2', 'C#3', 'A3'], ['D3', 'A3', 'F#4'], ['B2', 'F#3', 'D4'], ['C#3', 'G#3', 'F4']];
  for (let bar = 0; bar < 16; bar++) { const c = ch[bar % 4], b = bar * 4; s.pad(b, c, 4, 0.036, 3); s.string(b, c[0], 2, 0.11); s.drum(b, 0.18, 48); }
  const say = [[0, 'C#5', 0.5], [0.5, 'F#5', 1], [4, 'A5', 0.5], [4.5, 'F#5', 1], [8, 'D5', 0.5], [8.5, 'B5', 1], [12, 'G#5', 0.5], [12.5, 'F5', 1]];
  for (const h of [0, 16, 32, 48]) for (const [a, n, d] of say) for (const [e, g, p] of [[0, 0.16, -0.5], [1.25, 0.08, 0.6], [2.5, 0.04, -0.7]]) s.harp(h + a + e, h % 32 ? up(n, -1) : n, g, p);
  for (const [a, n, d] of [[34, 'A4', 3], [38, 'F#4', 3], [42, 'B4', 3], [46, 'G#4', 2], [50, 'C#5', 3], [54, 'A4', 3], [58, 'D5', 2], [60, 'C#5', 3.5]]) s.flute(a, n, d, 0.08);
  return s;
}

/** Heavy march in D Phrygian over constant drums. */
function wastes() {
  const s = new Song(92, 64);
  const ch = [['D3', 'A3', 'D4'], ['D#3', 'A#3', 'D#4'], ['C3', 'G3', 'D#4'], ['D3', 'A3', 'D4']];
  for (let bar = 0; bar < 16; bar++) {
    const c = ch[bar % 4], b = bar * 4;
    s.pad(b, c, 4, 0.04, 6); for (const [t, k] of [[0, 0], [0.75, 0], [1.5, 1], [2, 0], [3, 2]]) s.string(b + t, up(c[k], -1), 0.7, 0.14);
    s.drum(b, 0.55, 50); s.drum(b + 1.5, 0.3, 58); s.drum(b + 2, 0.45, 50); s.drum(b + 3, 0.3, 90); for (const t of [1, 3, 3.5]) s.tick(b + t, 0.13);
  }
  twice([[0, 'D4', 2], [2, 'F4', 1], [3, 'G4', 1], [4, 'D#4', 3.5], [8, 'C4', 1], [9, 'D#4', 1], [10, 'G4', 2], [12, 'F4', 1], [13, 'D#4', 1], [14, 'D4', 2], [16, 'A4', 2], [18, 'G4', 1], [19, 'F4', 1], [20, 'A#4', 2], [22, 'G4', 2], [24, 'D#4', 1.5], [25.5, 'F4', 0.5], [26, 'G4', 2], [28, 'D4', 3.5]], (a, n, d, r) => { s.brass(a, n, d, 0.07); if (r) s.flute(a, up(n), d, 0.06, -0.3); });
  return s;
}

/** Dark procession in G minor: organ-like pads and running harp. */
function castle() {
  const s = new Song(88, 64);
  const ch = [['G2', 'D3', 'G3', 'A#3'], ['D#3', 'A#3', 'D#4', 'G4'], ['C3', 'G3', 'C4', 'D#4'], ['D3', 'A3', 'D4', 'F#4'], ['G2', 'D3', 'G3', 'A#3'], ['A2', 'D#3', 'A3', 'C4'], ['D3', 'A3', 'C4', 'F#4'], ['G2', 'D3', 'G3', 'A#3']];
  for (let bar = 0; bar < 16; bar++) { const c = ch[bar % 8], b = bar * 4; s.pad(b, c, 4, 0.045, 7); [0, 1, 2, 3, 2, 3, 2, 1].forEach((k, i) => s.harp(b + i / 2, up(c[k]), 0.1, i / 4 - 0.9)); s.drum(b, 0.35, 48); s.drum(b + 3, 0.18, 48); }
  twice([[0, 'D5', 2], [2, 'A#4', 1], [3, 'C5', 1], [4, 'A#4', 2], [6, 'G4', 2], [8, 'D#5', 2], [10, 'C5', 2], [12, 'A4', 3], [16, 'D5', 1], [17, 'G5', 2], [19, 'F5', 1], [20, 'D#5', 2], [22, 'C5', 2], [24, 'F#4', 1], [25, 'A4', 1], [26, 'C5', 2], [28, 'A#4', 3.5]], (a, n, d, r) => { s.brass(a, up(n, -1), d, 0.06); if (r) s.flute(a, n, d, 0.08); });
  return s;
}

/** Final battle in C minor: relentless strings under a brass theme. */
function boss() {
  const s = new Song(164, 64);
  const ch = [['C3', 'D#3', 'G3'], ['G#2', 'C3', 'D#3'], ['F2', 'G#2', 'C3'], ['G2', 'B2', 'D3'], ['C3', 'D#3', 'G3'], ['A#2', 'D3', 'F3'], ['G#2', 'C3', 'D#3'], ['G2', 'B2', 'F3']];
  for (let bar = 0; bar < 16; bar++) {
    const c = ch[bar % 8], b = bar * 4;
    s.pad(b, c, 4, 0.036, 7); [0, 1, 0, 2, 0, 1, 2, 1].forEach((k, i) => { s.string(b + i / 2, up(c[k], i % 4 === 2 ? -1 : 0), 0.42, i % 4 ? 0.13 : 0.19, -0.2); s.tick(b + i / 2, i % 2 ? 0.22 : 0.1); });
    s.drum(b, 0.65, 56); s.drum(b + 0.75, 0.3); s.drum(b + 1, 0.4, 118); s.drum(b + 2, 0.6, 56); s.drum(b + 2.75, 0.3); s.drum(b + 3, 0.42, 118); if (bar % 4 === 3) for (let i = 0; i < 4; i++) s.drum(b + 3 + i / 4, 0.3 + i * 0.08, 96);
  }
  twice([[0, 'C5', 1.5], [1.5, 'D5', 0.5], [2, 'D#5', 2], [4, 'G#4', 1], [5, 'C5', 1], [6, 'D#5', 2], [8, 'F5', 1.5], [9.5, 'D#5', 0.5], [10, 'C5', 2], [12, 'B4', 1], [13, 'D5', 1], [14, 'G4', 2], [16, 'G5', 1.5], [17.5, 'F5', 0.5], [18, 'D#5', 1], [19, 'C5', 1], [20, 'D5', 1], [21, 'F5', 1], [22, 'A#4', 2], [24, 'C5', 1], [25, 'D#5', 1], [26, 'G#5', 2], [28, 'G5', 1.5], [29.5, 'F5', 0.5], [30, 'D5', 1.8]], (a, n, d, r) => { s.brass(a, up(n, -1), d, 0.075); s.brass(a, n, d, 0.045, -0.2); if (r) s.flute(a, up(n), d, 0.06); });
  return s;
}

const REALMS = { swamp, graveyard, desert, frostpeak, cavern, wastes, castle };

function sfx(name, dur, fn, peak = 0.7) {
  // Own noise seed per effect, so adding one never alters the others.
  seed = [...name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const n = Math.round(dur * SR), b = new Float32Array(n);
  let m = 1e-6;
  for (let i = 0; i < n; i++) { b[i] = fn(i / SR, i / n); m = Math.max(m, Math.abs(b[i])); }
  for (let i = 0; i < n; i++) b[i] *= (peak / m) * Math.min(1, (n - i) / (SR * 0.01));
  wav(`${OUT}/sfx/${name}.wav`, b);
}
const sq = (p) => (Math.sin(p) > 0 ? 1 : -1);
const lowNoise = () => { let z = 0; return (k) => { z += (rnd() * 2 - 1 - z) * k; return z; }; };

const tmp = mkdtempSync(join(tmpdir(), 'game-audio-'));
try {
  title().save('theme_title', tmp, 0.46); prologue().save('theme_prologue', tmp); battle().save('theme_battle', tmp, 0.6); victory().save('theme_victory', tmp, 0.5); forest().save('theme_forest', tmp, 0.55); shrine().save('theme_shrine', tmp, 0.5); meadows().save('theme_meadows', tmp, 0.55); village().save('theme_village', tmp, 0.55); crafting().save('theme_crafting', tmp, 0.5);
  for (const [k, song] of Object.entries(REALMS)) song().save(`theme_${k}`, tmp, 0.55);
  boss().save('theme_boss', tmp, 0.62);
} finally { rmSync(tmp, { recursive: true }); }

sfx('ui_move', 0.05, (t) => sq(TAU * 520 * t) * Math.exp(-t * 60), 0.22);
sfx('ui_click', 0.13, (t) => sq(TAU * (t < 0.045 ? 620 : 930) * t) * Math.exp(-t * 22), 0.32);
sfx('ui_back', 0.13, (t) => sq(TAU * (t < 0.045 ? 520 : 350) * t) * Math.exp(-t * 22), 0.3);
sfx('ui_locked', 0.16, (t) => sq(TAU * 130 * t) * (t % 0.08 < 0.05 ? 1 : 0) * Math.exp(-t * 8), 0.28);
sfx('text_blip', 0.03, (t) => Math.sin(TAU * 740 * t) * Math.exp(-t * 90), 0.18);
{ const n = lowNoise(); sfx('portal_open', 1.9, (t, u) => (Math.sin(TAU * (45 * t + 60 * t * t)) * 0.7 + Math.sin(TAU * (90 * t + 118 * t * t) + 3 * Math.sin(TAU * 7 * t)) * 0.4 + n(0.05 + u * 0.4) * 1.2) * Math.sin(Math.PI * u ** 0.6)); }
{ const n = lowNoise(); sfx('horde_roar', 1.6, (t, u) => (sq(TAU * (78 * t + 5 * Math.sin(TAU * 3 * t))) * 0.35 + Math.sin(TAU * 112 * t + 5 * Math.sin(TAU * 31 * t)) * 0.6 + n(0.2) * 1.4) * Math.sin(Math.PI * u ** 0.5) * (0.75 + 0.25 * Math.sin(TAU * 24 * t))); }
sfx('relic_steal', 1.8, (t) => [1568, 1244.5, 932.3, 622.3, 466.2].reduce((a, f, i) => { const s = t - i * 0.13; return s < 0 ? a : a + (Math.sin(TAU * f * s) + 0.4 * Math.sin(TAU * f * 2.76 * s)) * Math.exp(-s * 4); }, 0), 0.6);
{ const n = lowNoise(); sfx('fire_burst', 1.3, (t, u) => n(0.25) * Math.sin(Math.PI * u ** 0.35) + (rnd() > 0.9985 ? 1.2 : 0) * (1 - u), 0.55); }
sfx('awaken', 1.1, (t) => [392, 523.3, 659.3, 784].reduce((a, f, i) => { const s = t - i * 0.1; return s < 0 ? a : a + Math.sin(TAU * f * s) * Math.exp(-s * 5); }, 0), 0.5);
{ const n = lowNoise(); sfx('dice_roll', 0.55, (t) => [0, 0.07, 0.15, 0.22, 0.31, 0.42].reduce((a, d, i) => { const s = t - d; return s < 0 ? a : a + (Math.sin(TAU * (900 + i * 170) * s) * 0.5 + n(0.7) * 1.2) * Math.exp(-s * 70); }, 0), 0.5); }
{ const n = lowNoise(); sfx('sword_hit', 0.28, (t) => n(0.5) * 1.4 * Math.exp(-t * 26) + Math.sin(TAU * (170 * t - 160 * t * t)) * Math.exp(-t * 16), 0.7); }
{ const n = lowNoise(); sfx('critical_hit', 0.6, (t) => n(0.6) * 1.5 * Math.exp(-t * 14) + Math.sin(TAU * (120 * t - 60 * t * t)) * 1.3 * Math.exp(-t * 8) + Math.sin(TAU * 1760 * t) * 0.35 * Math.exp(-t * 9), 0.8); }
{ const n = lowNoise(); sfx('attack_miss', 0.25, (t, u) => n(0.15 + u * 0.5) * Math.sin(Math.PI * u), 0.4); }
{ const n = lowNoise(); sfx('spell_cast', 0.6, (t, u) => (Math.sin(TAU * (420 * t + 900 * t * t) + 2 * Math.sin(TAU * 26 * t)) + n(0.5) * 0.5) * Math.sin(Math.PI * u ** 0.5), 0.45); }
sfx('key_item', 1.6, (t) => [523.3, 659.3, 784, 1046.5, 1318.5, 1568].reduce((a, f, i) => { const s = t - i * 0.11; return s < 0 ? a : a + (Math.sin(TAU * f * s) + 0.35 * Math.sin(TAU * f * 2 * s)) * Math.exp(-s * 2.8); }, 0), 0.5);
sfx('heal', 0.8, (t) => [523.3, 659.3, 784, 1046.5].reduce((a, f, i) => { const s = t - i * 0.08; return s < 0 ? a : a + Math.sin(TAU * f * s) * Math.exp(-s * 6); }, 0), 0.45);
sfx('level_up', 1.4, (t) => [392, 523.3, 659.3, 784, 1046.5, 1318.5].reduce((a, f, i) => { const s = t - i * 0.09; return s < 0 ? a : a + (Math.sin(TAU * f * s) + 0.3 * sq(TAU * f * s)) * Math.exp(-s * 3.4); }, 0), 0.5);
sfx('encounter', 0.6, (t) => sq(TAU * (220 + 440 * ((t * 6) % 1)) * t) * (1 - t / 0.6), 0.32);
sfx('flee', 0.4, (t) => [0, 0.09, 0.18, 0.27].reduce((a, d, i) => { const s = t - d; return s < 0 ? a : a + Math.sin(TAU * (260 + i * 60) * s) * Math.exp(-s * 40); }, 0), 0.5);
sfx('defeat', 1.5, (t) => [392, 349.2, 311.1, 233.1].reduce((a, f, i) => { const s = t - i * 0.25; return s < 0 ? a : a + (Math.sin(TAU * f * s) + 0.4 * Math.sin(TAU * f / 2 * s)) * Math.exp(-s * 3); }, 0), 0.5);
sfx('coins', 0.45, (t) => [0, 0.06, 0.13, 0.19].reduce((a, d, i) => { const s = t - d; return s < 0 ? a : a + (Math.sin(TAU * (2100 + i * 310) * s) + 0.5 * Math.sin(TAU * (3400 + i * 470) * s)) * Math.exp(-s * 26); }, 0), 0.4);
{ const n = lowNoise(); sfx('node_hit', 0.2, (t) => n(0.6) * 1.2 * Math.exp(-t * 34) + Math.sin(TAU * (240 * t - 300 * t * t)) * Math.exp(-t * 24), 0.55); }
sfx('gather', 0.35, (t) => [659.3, 880, 1174.7].reduce((a, f, i) => { const s = t - i * 0.06; return s < 0 ? a : a + Math.sin(TAU * f * s) * Math.exp(-s * 16); }, 0), 0.4);
sfx('bubble', 0.22, (t) => [0, 0.08].reduce((a, d, i) => { const s = t - d; return s < 0 ? a : a + Math.sin(TAU * ((260 + i * 90) * s + 900 * s * s)) * Math.exp(-s * 22); }, 0), 0.35);
{ const n = lowNoise(); sfx('hammer', 0.4, (t) => [1240, 1893, 2760, 3630].reduce((a, f, i) => a + Math.sin(TAU * f * t) * Math.exp(-t * (11 + i * 5)) / (i + 1.4), 0) + n(0.7) * Math.exp(-t * 60), 0.5); }
{ const n = lowNoise(); sfx('stitch', 0.07, (t, u) => n(0.8) * Math.sin(Math.PI * u) + Math.sin(TAU * 1500 * t) * Math.exp(-t * 90) * 0.4, 0.16); }
