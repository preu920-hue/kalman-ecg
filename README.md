# ECG Denoising using Kalman Filter — Virtual Lab simulation

Based on: Manju B.R., Sneha M.R., "ECG Denoising Using Wiener Filter and Kalman Filter",
Procedia Computer Science 171 (2020) 273–281. **Only the Kalman filter part is implemented.**

React + Vite, same layout as the earlier Kalman lab (controls on the left, plots on the right, Instructions panel, footer).
All computation runs in the browser (`src/utils/ecg.js`).

## Run
```
npm install
npm run dev      # development server
npm run build    # production build in dist/
```
`dist/` is ready to host on any static server (`base: "./"`).

## Steps (each result appears only after its button is pressed)
1. **Load Signal** – Signal Preset = MIT-BIH records 103, 105, 121 (the paper's records), lead MLII,
   first 3600 samples (10 s at 360 Hz), real data in `src/data/mitbih.json`, DC offset removed.
2. **Add Noise** – Noise Type (powerline 50 Hz 0.5 mV, baseline wander 0.3 mV, muscle artifact 0.15 mV r.m.s.)
   and Noise Level (Low ×0.5 / Medium / High ×2), then **Load Noise**. Graph 1: desired ECG + noise; Graph 2: corrupted ECG.
3. **Kalman Filter** – parameters grouped as Time Update (A = 1, B·u = 0, Q, d0 = x(0), P0) and
   Measurement Update (H = 1, R). Defaults Q = 0.001, R = 0.01, P0 = 1 (K∞ = 0.27). Results: combined
   desired / corrupted / filtered graph and the Kalman gain graph.
4. **Performance** – separate buttons SNR, MSE, PRD (with the paper's Table 1 Kalman values), PSD, Spectrogram, Magnitude Response.

The full workflow explanation is in `docs/Kalman_ECG_Simulation_Workflow.pdf`.

## Verified numbers (defaults, record 103)
| Noise | SNR before → after (dB) | MSE after | PRD after (%) | Paper Kalman SNR |
|---|---|---|---|---|
| Powerline | −1.20 → 4.50 | 0.0336 | 59.6 | 4.77 |
| Baseline wander | 2.91 → 1.52 | 0.0669 | 84.0 | 3.33 |
| Muscle artifact | 6.25 → 6.80 | 0.0198 | 45.7 | 5.32 |

PSD at 50 Hz (PLI): 0.985 → −8.12 dB/Hz (paper: 1.063 → −9.339). Records 105 / 121 with PLI: 5.83 / 4.43 dB (paper 5.42 / 6.41).
