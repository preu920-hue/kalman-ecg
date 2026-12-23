/* ECG denoising with a scalar Kalman filter (technical reference: Manju B.R. & Sneha M.R., Procedia Computer Science 171 (2020) 273–281).
   Everything is computed live in the browser from the student's selections; no result is hard-coded. */
import RAW from "../data/mitbih.json";

export const FS = 360; // MIT-BIH sampling rate (Hz)
export const N = 3600; // "sampling number 3600" used in the paper = first 10 s

/* ---------------- Step 1: dataset ---------------- */
export const RECORDS = [
  {
    id: "103", label: "MIT-BIH Record 103",
    sample: "Normal sinus rhythm, about 70 beats/min, tall R-peaks (about 2 mV).",
    type: "Normal sinus rhythm (regular heartbeat).",
    traits: "About 70 beats/min, evenly spaced. Tall, sharp R-peaks of about 2 mV and a steady, flat baseline.",
  },
  {
    id: "105", label: "MIT-BIH Record 105",
    sample: "Normal sinus rhythm, about 83 beats/min, with mild background noise in the recording.",
    type: "Normal sinus rhythm with a faster heart rate.",
    traits: "About 83 beats/min. R-peaks of about 1.5 mV. The recording already has a little background noise of its own.",
  },
  {
    id: "121", label: "MIT-BIH Record 121",
    sample: "Normal sinus rhythm, slow rate of about 60 beats/min, smaller R-peaks (about 1 mV).",
    type: "Normal sinus rhythm with a slow heart rate.",
    traits: "About 60 beats/min, so beats are further apart. Smaller R-peaks of about 1 mV.",
  },
];

/* First 3600 samples of lead MLII, converted to mV with gain 200 adu/mV, baseline 1024.
   The record's mean (DC offset) is removed so that SNR/PRD measure the ECG waves, not the offset. */
export const loadRecord = (id) => {
  const mv = RAW[id];
  const mean = mv.reduce((a, b) => a + b, 0) / mv.length;
  return { raw: mv, d: mv.map((v) => v - mean), mean };
};

/* ---------------- Step 2: noise ---------------- */
export const NOISES = [
  {
    id: "pli", label: "Powerline interference (50 Hz)",
    what: "Interference from the mains electricity supply, picked up by the electrodes and lead wires.",
    freq: "50 Hz (one single frequency).",
    effect: "Adds a fast, regular ripple over the whole ECG. The baseline looks thick and small P and T waves get hidden.",
  },
  {
    id: "bw", label: "Baseline wander",
    what: "Slow drift of the baseline caused by breathing, body movement and changing electrode contact.",
    freq: "Below 1 Hz (here 0.3 Hz plus a slower 0.05 Hz drift).",
    effect: "The whole ECG slowly moves up and down. Beat shapes stay, but the flat baseline is lost, so wave heights are misread.",
  },
  {
    id: "ma", label: "Muscle artifact (EMG)",
    what: "Electrical activity of skeletal muscles when the patient moves, tenses or shivers.",
    freq: "Broadband and random, about 20–180 Hz.",
    effect: "Adds random fast fuzz over the whole signal. It overlaps the frequencies of the QRS complex, so it is hard to remove without blunting the R-peaks.",
  },
];

export const LEVELS = [
  { id: 0.5, label: "Low", desc: "Much smaller than the R-peaks. P, QRS and T waves remain clear, with only a slight ripple or baseline drift." },
  { id: 1, label: "Medium", desc: "About the size of the P and T waves. Smaller waves may become hard to identify, while the QRS complex stays relatively clear." },
  { id: 2, label: "High", desc: "Close to the size of the QRS complex. P and T waves may be buried in noise and the ECG waveform is strongly distorted." },
];

// base amplitudes at level ×1 (mV)
export const NOISE_BASE = { pli: 0.5, bw: 0.3, ma: 0.15 };

const mulberry32 = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const gaussian = (rand) => {
  let u = 0;
  while (u === 0) u = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
};

/* 2nd-order Butterworth high-pass (bilinear transform) */
const highpass = (x, fc) => {
  const K = Math.tan((Math.PI * fc) / FS);
  const q = Math.SQRT2;
  const norm = 1 / (1 + q * K + K * K);
  const b0 = norm, b1 = -2 * norm, b2 = norm;
  const a1 = 2 * (K * K - 1) * norm, a2 = (1 - q * K + K * K) * norm;
  const y = new Array(x.length).fill(0);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let n = 0; n < x.length; n++) {
    const v = b0 * x[n] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[n]; y2 = y1; y1 = v; y[n] = v;
  }
  return y;
};

export const makeNoise = (kind, level, seed = 1) => {
  const A = NOISE_BASE[kind] * level;
  const t = (n) => n / FS;
  if (kind === "pli") return Array.from({ length: N }, (_, n) => A * Math.sin(2 * Math.PI * 50 * t(n)));
  if (kind === "bw")
    return Array.from({ length: N }, (_, n) => A * Math.sin(2 * Math.PI * 0.3 * t(n) + 0.5) + 0.3 * A * Math.sin(2 * Math.PI * 0.05 * t(n)));
  // muscle artifact: Gaussian noise, high-passed at 20 Hz, scaled to standard deviation A
  const rand = mulberry32(seed * 7919 + 17);
  const w = highpass(Array.from({ length: N + 200 }, () => gaussian(rand)), 20).slice(200);
  const sd = Math.sqrt(w.reduce((a, v) => a + v * v, 0) / N);
  return w.map((v) => (A * v) / sd);
};

/* ---------------- Step 3: Kalman filter (paper eqs. 6–10) ----------------
   State d_k = ECG sample, A = 1, B·u = 0, H = 1 (scalar random-walk model).
   Time update:        d_k⁻ = A d_{k-1} + B u_k ,  P_k⁻ = A P_{k-1} Aᵀ + Q
   Measurement update: K = P_k⁻Hᵀ (H P_k⁻ Hᵀ + R)⁻¹ , d̂_k = d_k⁻ + K (x_k − H d_k⁻) , P_k = (I − K H) P_k⁻ */
export const KALMAN_DEFAULTS = { Q: 1e-3, R: 1e-2, P0: 1, A: 1, H: 1 };
export const Q_OPTIONS = [1e-4, 1e-3, 1e-2, 1e-1];
export const R_OPTIONS = [1e-3, 1e-2, 1e-1];

export const runKalman = (x, { Q, R, P0, A = 1, H = 1 }) => {
  const y = new Array(x.length), K = new Array(x.length), P = new Array(x.length);
  let d = x[0], p = P0; // d0 = first measured sample, P0 = initial error covariance
  for (let k = 0; k < x.length; k++) {
    const dPrior = A * d;
    const pPrior = A * p * A + Q;
    const g = (pPrior * H) / (H * pPrior * H + R);
    d = dPrior + g * (x[k] - H * dPrior);
    p = (1 - g * H) * pPrior;
    y[k] = d; K[k] = g; P[k] = p;
  }
  return { y, K, P };
};

/* steady-state gain of the scalar random-walk filter: K²/(1−K) = Q/R */
export const steadyGain = (Q, R) => {
  const r = Q / R;
  return (-r + Math.sqrt(r * r + 4 * r)) / 2;
};

/* frequency response of the steady-state filter d̂_k = (1−K) d̂_{k−1} + K x_k */
export const filterResponse = (Kss, freqs) =>
  freqs.map((f) => {
    const w = (2 * Math.PI * f) / FS;
    const a = 1 - Kss;
    const re = 1 - a * Math.cos(w), im = a * Math.sin(w);
    return Kss / Math.sqrt(re * re + im * im);
  });

/* ---------------- Step 4: performance ---------------- */
export const metrics = (d, y) => {
  let sd = 0, se = 0;
  for (let i = 0; i < d.length; i++) {
    sd += d[i] * d[i];
    se += (d[i] - y[i]) ** 2;
  }
  return { snr: 10 * Math.log10(sd / se), mse: se / d.length, prd: 100 * Math.sqrt(se / sd) };
};

/* N-point DFT of a real signal (N = 3600 is not a power of two, so a direct DFT with a twiddle table is used) */
const TW = (() => {
  const c = new Float64Array(N), s = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    c[i] = Math.cos((2 * Math.PI * i) / N);
    s[i] = Math.sin((2 * Math.PI * i) / N);
  }
  return { c, s };
})();

export const dft = (x) => {
  const M = N / 2 + 1;
  const re = new Float64Array(M), im = new Float64Array(M);
  for (let k = 0; k < M; k++) {
    let r = 0, m = 0, idx = 0;
    for (let n = 0; n < N; n++) {
      r += x[n] * TW.c[idx];
      m -= x[n] * TW.s[idx];
      idx += k;
      if (idx >= N) idx -= N;
    }
    re[k] = r; im[k] = m;
  }
  return { re, im };
};

/* periodogram (rectangular window, one-sided, dB/Hz) – like MATLAB periodogram(x,[],N,Fs) */
export const periodogram = (X) => {
  const M = X.re.length;
  const out = [];
  for (let k = 0; k < M; k++) {
    let p = (X.re[k] ** 2 + X.im[k] ** 2) / (FS * N);
    if (k > 0 && k < M - 1) p *= 2;
    out.push({ x: (k * FS) / N, y: 10 * Math.log10(Math.max(p, 1e-20)) });
  }
  return out;
};

/* two-sided magnitude spectrum |X(f)|/N from −Fs/2 to Fs/2 */
export const magnitudeSpectrum = (X) => {
  const M = X.re.length;
  const pos = [];
  for (let k = 0; k < M; k++) pos.push({ x: (k * FS) / N, y: Math.hypot(X.re[k], X.im[k]) / N });
  const neg = pos.slice(1, M - 1).map((p) => ({ x: -p.x, y: p.y })).reverse();
  return [...neg, ...pos];
};

/* radix-2 FFT (in place) for the spectrogram */
const fft = (re, im) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
        const vi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
      }
    }
  }
};

/* spectrogram: MATLAB's default spectrogram(x,[],[],[],fs) settings (time axis 1–9 s, like Fig. 5 of the reference paper):
   x split into 8 segments → Hamming window 800 samples (2.2 s), 50 % overlap (400), nfft = 1024, PSD in dB/Hz */
export const SPEC = { win: 800, hop: 400, nfft: 1024 };
export const spectrogram = (x) => {
  const { win, hop, nfft } = SPEC;
  const w = Array.from({ length: win }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (win - 1)));
  const U = w.reduce((a, v) => a + v * v, 0);
  const frames = [], times = [];
  for (let s = 0; s + win <= x.length; s += hop) {
    const re = new Float64Array(nfft), im = new Float64Array(nfft);
    for (let i = 0; i < win; i++) re[i] = x[s + i] * w[i];
    fft(re, im);
    const col = new Float32Array(nfft / 2 + 1);
    for (let k = 0; k <= nfft / 2; k++) {
      let p = (re[k] ** 2 + im[k] ** 2) / (FS * U);
      if (k > 0 && k < nfft / 2) p *= 2;
      col[k] = 10 * Math.log10(Math.max(p, 1e-16));
    }
    frames.push(col);
    times.push((s + win / 2) / FS);
  }
  const freqs = Array.from({ length: nfft / 2 + 1 }, (_, k) => (k * FS) / nfft);
  return { frames, times, freqs };
};

export const at = (series, f) => series.reduce((b, p) => (Math.abs(p.x - f) < Math.abs(b.x - f) ? p : b), series[0]);

/* settling of the Kalman gain: first sample after which |K_k − K∞| stays below tol */
export const settleIndex = (K, Kss, tol = 1e-3) => {
  for (let i = K.length - 1; i >= 0; i--) if (Math.abs(K[i] - Kss) >= tol) return i + 1;
  return 0;
};

/* run the whole chain (record + noise + Kalman) for one record: used for the 3-dataset metrics table */
export const evaluate = (id, noiseCfg, kf) => {
  const { d } = loadRecord(id);
  const v = makeNoise(noiseCfg.kind, noiseCfg.level, 1);
  const x = d.map((a, i) => a + v[i]);
  const { y } = runKalman(x, kf);
  return { noisy: metrics(d, x), kalman: metrics(d, y) };
};

/* average PSD (linear power, returned in dB/Hz) over a frequency band */
export const bandPower = (psd, lo, hi) => {
  let s = 0, c = 0;
  psd.forEach((p) => { if (p.x >= lo && p.x <= hi) { s += 10 ** (p.y / 10); c++; } });
  return 10 * Math.log10(s / c);
};
