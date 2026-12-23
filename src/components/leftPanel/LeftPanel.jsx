import { useContext, useEffect, useMemo, useState } from "react";
import { SimulationContext } from "../../context/SimulationContext";
import styles from "./leftPanel.module.css";
import { ChartCard, SectionTitle, COLORS } from "../graph/Chart";
import { Spectrogram } from "../graph/Spectrogram";
import { NOISES, RECORDS, FS, N, at, NOISE_BASE, LEVELS, settleIndex } from "../../utils/ecg";

const NOISE_NAME = { pli: "powerline interference", bw: "baseline wander", ma: "muscle artifact" };
const sampleTitle = (x) => `Sample ${Math.round(x)}  ·  t = ${(x / FS).toFixed(3)} s`;

const toXY = (arr) => arr.map((y, x) => ({ x, y }));

const card = { color: "#263746", background: "#fff", borderRadius: 10, padding: "0.9rem 1.1rem", boxShadow: "0 2px 12px rgba(0,0,0,0.08)", marginTop: "1rem", textAlign: "left" };

const MagGuide = () => (
  <ul style={{ margin: "0.2rem 0 0 1.1rem", lineHeight: 1.5 }}>
    <li>The magnitude response shows which frequencies are present in the signal and how strong they are: x-axis = frequency in hertz (two-sided, negative and positive), y-axis = magnitude.</li>
    <li>The ECG itself appears as the low-frequency cluster around 0 Hz. A sharp, isolated peak marks a noise component: powerline interference gives two peaks, at +50 Hz and −50 Hz.</li>
    <li>Compare the height of the same peaks in the noisy and the Kalman-filtered plot (same scale). A lower peak means that frequency was reduced by the filter.</li>
    <li>Observe: the noisy signal shows clear peaks at ±50 Hz; after Kalman filtering only small peaks remain at ±50 Hz, so the noise is reduced but not completely removed, while the ECG cluster around 0 Hz is kept.</li>
  </ul>
);

const SpecGuide = () => (
  <ul style={{ margin: "0.2rem 0 0 1.1rem", lineHeight: 1.5 }}>
    <li>x-axis = time, y-axis = frequency, colour = power (yellow strong, blue weak). Both plots use the same colour scale.</li>
    <li>Noise shows up as its own band: a horizontal line at 50 Hz (powerline), a bright strip near 0 Hz (baseline wander) or a lighter area above 20 Hz (muscle artifact).</li>
    <li>Compare the same band in both plots: if it is darker in the Kalman plot, that noise was reduced; the ECG band (about 0–20 Hz) should stay similar.</li>
  </ul>
);

/* view-window selector for the long time-domain graphs */
const WINDOWS = [
  { label: "First 2 s", max: 2 * FS },
  { label: "First 5 s", max: 5 * FS },
  { label: "Full 10 s", max: N },
];
const WindowChips = ({ value, onChange }) => (
  <div className={styles.chips}>
    <span>View:</span>
    {WINDOWS.map((w) => (
      <button key={w.label} type="button" className={value === w.max ? styles.chipOn : styles.chip} onClick={() => onChange(w.max)}>
        {w.label}
      </button>
    ))}
  </div>
);

const METRIC = {
  snr: {
    title: "Signal-to-Noise Ratio (SNR)", short: "SNR",
    formula: "SNR = 10·log₁₀( Σ d(n)² / Σ ( d(n) − ŷ(n) )² )   [dB]",
    better: "Higher is better: the signal is stronger than the remaining error.",
    unit: "dB", digits: 3, idx: 0, key: "snr",
  },
  mse: {
    title: "Mean Square Error (MSE)", short: "MSE",
    formula: "MSE = (1/N)·Σ ( d(n) − ŷ(n) )²   [mV²]",
    better: "Lower is better: the average squared distance from the clean ECG.",
    unit: "mV²", digits: 4, idx: 1, key: "mse",
  },
  prd: {
    title: "Percentage Root-mean-square Difference (PRD)", short: "PRD",
    formula: "PRD = 100·√( Σ ( d(n) − ŷ(n) )² / Σ d(n)² )   [%]",
    better: "Lower is better: the distortion of the ECG shape, in percent. It is the standard ECG quality measure.",
    unit: "%", digits: 2, idx: 2, key: "prd",
  },
};

export const LeftPanel = () => {
  const { record, noiseCfg, kf, shown, scrollTo, ecg, noise, x, kal, Kss, perf, spectra, specs } = useContext(SimulationContext);
  const [w1, setW1] = useState(N);
  const [w2, setW2] = useState(2 * FS);
  const [w3, setW3] = useState(2 * FS);



  useEffect(() => {
    if (!scrollTo) return;
    const t = setTimeout(() => document.getElementById(`sec-${scrollTo.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    return () => clearTimeout(t);
  }, [scrollTo]);

  const s = useMemo(
    () => ({
      d: ecg ? toXY(ecg.d) : [],
      v: noise ? toXY(noise) : [],
      x: x ? toXY(x) : [],
      y: kal ? toXY(kal.y) : [],
      K: kal ? toXY(kal.K) : [],
    }),
    [ecg, noise, x, kal]
  );

  if (!record) {
    return (
      <div className={styles.leftPanelContainer}>
      </div>
    );
  }

  const nk = noiseCfg?.kind;
  const nName = nk ? NOISE_NAME[nk] : "";
  const dRange = [Math.min(...ecg.d), Math.max(...ecg.d)];
  const xRange = x ? [Math.min(...x, ...ecg.d), Math.max(...x, ...ecg.d)] : dRange;
  const pad = (r) => [Math.floor((r[0] - 0.1) * 5) / 5, Math.ceil((r[1] + 0.1) * 5) / 5];
  const [ya, yb] = pad(xRange);

  return (
    <div className={styles.leftPanelContainer}>
      <div style={{ padding: "0 1rem 1.5rem" }}>
        {/* ---------------- Step 1 ---------------- */}
        <div id="sec-signal">
          <SectionTitle note={`${RECORDS.find((r) => r.id === record).type} Sampling frequency ${FS} Hz, 10 s shown.`}>
            Step 1: Original ECG signal
          </SectionTitle>
          <ChartCard
            title={`Original ECG signal: MIT-BIH Record ${record}`}
            datasets={[{ label: "Original ECG d(n)", data: s.d, borderColor: COLORS.desired, borderWidth: 1.4 }]}
            xLabel="Sample index"
            yLabel="Amplitude (mV)"
            yUnit=" mV"
            xTitle={sampleTitle}
            xMin={0}
            xMax={w1}
            yMin={pad(dRange)[0]}
            yMax={pad(dRange)[1]}
            height={100}
          >
            <WindowChips value={w1} onChange={setW1} />
          </ChartCard>
        </div>

        {/* ---------------- Step 2 ---------------- */}
        {noiseCfg && (
          <div id="sec-noise">
            <SectionTitle
              note={`${NOISES.find((n) => n.id === nk).label}, ${LEVELS.find((l) => l.id === noiseCfg.level).label.toLowerCase()} level (${(NOISE_BASE[nk] * noiseCfg.level).toFixed(2)} mV${nk === "ma" ? " r.m.s." : ""}) added to the ECG: x(n) = d(n) + v(n).`}
            >
              Step 2: Noisy ECG signal
            </SectionTitle>
            <ChartCard
              title={`Noisy ECG: Record ${record} + ${nName}`}
              subtitle="Amber = noisy ECG, green = original ECG. Hover to read both at the same sample."
              datasets={[
                { label: "Noisy ECG x(n)", data: s.x, borderColor: COLORS.noisy, backgroundColor: COLORS.noisy, borderWidth: 1.4 },
                { label: "Original ECG d(n)", data: s.d, borderColor: COLORS.desired, backgroundColor: COLORS.desired, borderWidth: 1.8 },
              ]}
              xLabel="Sample index"
              yLabel="Amplitude (mV)"
              yUnit=" mV"
              xTitle={sampleTitle}
              xMin={0}
              xMax={w2}
              yMin={ya}
              yMax={yb}
              height={120}
            >
              <WindowChips value={w2} onChange={setW2} />
            </ChartCard>
          </div>
        )}

        {/* ---------------- Step 3 ---------------- */}
        {kf && kal && (
          <div id="sec-kalman">
            <SectionTitle note={`Q = ${kf.Q}, R = ${kf.R}. For every sample the filter predicts the next value (time update) and then corrects it with the noisy measurement (measurement update).`}>
              Step 3: Kalman-filtered ECG signal
            </SectionTitle>

            <ChartCard
              title={`Original, noisy and Kalman-filtered ECG: Record ${record}`}
              subtitle="Amber = noisy input, green = original ECG, blue = Kalman output. Click a legend item to hide or show a signal."
              datasets={[
                { label: "Noisy ECG x(n)", data: s.x, borderColor: "rgba(245,158,11,0.7)", backgroundColor: COLORS.noisy, borderWidth: 1.1 },
                { label: "Original ECG d(n)", data: s.d, borderColor: COLORS.desired, backgroundColor: COLORS.desired, borderWidth: 2 },
                { label: "Kalman-filtered ECG d̂(n)", data: s.y, borderColor: COLORS.kalman, backgroundColor: COLORS.kalman, borderWidth: 2 },
              ]}
              xLabel="Sample index"
              yLabel="Amplitude (mV)"
              yUnit=" mV"
              xTitle={sampleTitle}
              xMin={0}
              xMax={w3}
              yMin={ya}
              yMax={yb}
              height={130}
            >
              <WindowChips value={w3} onChange={setW3} />
            </ChartCard>

            {(() => {
              const K = kal.K;
              const n = settleIndex(K, Kss);
              const show = Math.max(30, Math.min(200, Math.ceil((n + 10) / 10) * 10));
              const kk = K.slice(0, show + 1).map((y, x) => ({ x, y }));
              const one = kk.map((p) => ({ x: p.x, y: 1 }));
              return (
                <ChartCard
                  title="Kalman gain over the iterations: correction vs prediction"
                  subtitle="Each iteration: output = prediction + Kₖ × (measurement − prediction)"
                  datasets={[
                    { label: "Kₖ = weight on the new measurement (correction)", data: kk, borderColor: COLORS.gain, backgroundColor: "rgba(147,51,234,0.35)", fill: "origin", borderWidth: 2.2, pointRadius: 2.5, pointBackgroundColor: COLORS.gain },
                    { label: "1 − Kₖ = weight on the prediction", data: one, borderColor: "rgba(107,114,128,0.6)", backgroundColor: "rgba(156,163,175,0.25)", fill: "-1", borderWidth: 1, pointRadius: 0, tip: (p) => 1 - K[p.x] },
                    { label: `Gain settled at ${Kss.toFixed(3)} (iteration ${n})`, data: [{ x: n, y: 0 }, { x: n, y: 1 }], borderColor: "#10b981", borderDash: [4, 3], borderWidth: 1.6, pointRadius: 0, noTip: true },
                  ]}
                  xLabel="Iteration k (sample number)"
                  yLabel="Weight"
                  xTitle={(v) => `Iteration k = ${Math.round(v)}`}
                  xMin={0}
                  xMax={show}
                  yMin={0}
                  yMax={1}
                  height={110}
                >
                  <div className={styles.gainLine}>
                    Starts at <b>K₀ = {K[0].toFixed(2)}</b> (first guess uncertain → trust the measurement) · drops as the prediction becomes reliable · constant <b>K = {Kss.toFixed(2)}</b> after {n} iterations ({((1000 * n) / FS).toFixed(0)} ms)
                  </div>
                </ChartCard>
              );
            })()}
          </div>
        )}

        {/* ---------------- Step 4 ---------------- */}
        {kal && shown.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {["snr", "mse", "prd"].some((k) => shown.includes(k)) && perf && (
              <div id="sec-metrics" style={{ order: shown.findIndex((k) => ["snr", "mse", "prd"].includes(k)) }}>
                <div className={styles.resCard}>
                  <div className={styles.resTitle}>Kalman Filter Results: Record {record}</div>
                  <table className={styles.resTable}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: "left" }}>Metric</th>
                        <th>Noisy ECG</th>
                        <th style={{ color: COLORS.kalman }}>Kalman filtered</th>
                        <th>Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {["snr", "mse", "prd"].filter((k) => shown.includes(k)).map((k) => {
                        const m = METRIC[k];
                        const before = perf.before[k], after = perf.after[k];
                        const better = k === "snr" ? after > before : after < before;
                        const change = k === "snr" ? `${after - before >= 0 ? "+" : ""}${(after - before).toFixed(2)} dB` : `${(((after - before) / before) * 100).toFixed(1)} %`;
                        return (
                          <tr key={k}>
                            <td style={{ textAlign: "left" }}>
                              <div className={styles.resName}>{m.short}</div>
                              <div className={styles.resHint}>{m.unit} · {k === "snr" ? "higher" : "lower"} is better</div>
                            </td>
                            <td>{before.toFixed(m.digits)}</td>
                            <td style={{ color: better ? "#15803d" : "#b42318", fontWeight: 700 }}>{after.toFixed(m.digits)}</td>
                            <td style={{ color: better ? "#15803d" : "#b42318" }}>{change}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {shown.includes("psd") && spectra && (
              <div id="sec-psd" style={{ order: shown.indexOf("psd") }}>
                <SectionTitle note="Power of the noisy and the Kalman-filtered ECG at each frequency (periodogram of the full 10 s). Where the blue curve is below the amber one, the filter removed power.">
                  Power Spectral Density (PSD)
                </SectionTitle>
                {(() => {
                  const n50 = at(spectra.psdNoisy, 50).y, k50 = at(spectra.psdKal, 50).y;
                  return (
                    <>
                      <ChartCard
                        title="Periodogram PSD: noisy vs Kalman-filtered ECG"
                        subtitle={nk === "pli" ? `At 50 Hz: noisy ${n50.toFixed(3)} dB/Hz, Kalman ${k50.toFixed(3)} dB/Hz` : "Hover to read both curves at the same frequency"}
                        datasets={[
                          { label: "Noisy ECG", data: spectra.psdNoisy, borderColor: "rgba(245,158,11,0.85)", borderWidth: 1 },
                          { label: "Kalman-filtered ECG", data: spectra.psdKal, borderColor: COLORS.kalman, borderWidth: 1 },
                          ...(nk === "pli" ? [{ label: "_50", data: [{ x: 50, y: n50 }, { x: 50, y: k50 }], borderColor: COLORS.noise, backgroundColor: COLORS.noise, pointRadius: 4, showLine: false }] : []),
                        ]}
                        xLabel="Frequency (Hz)"
                        yLabel="Power/frequency (dB/Hz)"
                        yUnit=" dB/Hz"
                        xTitle={(f) => `f = ${f.toFixed(2)} Hz`}
                        xMin={0}
                        xMax={180}
                        yMin={-120}
                        yMax={20}
                        height={140}
                      />
                    </>
                  );
                })()}
              </div>
            )}

            {shown.includes("spec") && specs && (
              <div id="sec-spec" style={{ order: shown.indexOf("spec") }}>
                {(() => {
                  const { noisy, kal: kspec } = specs;
                  let vMax = -Infinity;
                  noisy.frames.forEach((f) => f.forEach((v) => (vMax = Math.max(vMax, v))));
                  vMax = Math.ceil(vMax / 5) * 5;
                  const vMin = vMax - 70; // 70 dB range: 50 Hz line at the top, ECG band in the middle, high-frequency floor near the bottom
                  return (
                    <>
                      <SectionTitle note={<SpecGuide />}>
                        Spectrogram
                      </SectionTitle>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                        <Spectrogram spec={noisy} title="Noisy signal" subtitle={`ECG + ${nName}`} vMin={vMin} vMax={vMax} mark50={nk === "pli"} />
                        <Spectrogram spec={kspec} title="Kalman filtered signal" subtitle={`Q = ${kf.Q}, R = ${kf.R}`} vMin={vMin} vMax={vMax} mark50={nk === "pli"} />
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {shown.includes("mag") && spectra && (
              <div id="sec-mag" style={{ order: shown.indexOf("mag") }}>
                <SectionTitle note={<MagGuide />}>
                  Magnitude Response
                </SectionTitle>
                {(() => {
                  const yMax = Math.ceil(Math.max(...spectra.magNoisy.map((q) => q.y)) * 11) / 10;
                  return [
                    ["a) Noisy signal", spectra.magNoisy, COLORS.noisy],
                    ["b) Kalman filtered ECG signal", spectra.magKal, COLORS.kalman],
                  ].map(([t, data, col]) => (
                    <ChartCard
                      key={t}
                      title="Magnitude Response"
                      subtitle={t}
                      datasets={[{ label: "Magnitude", data, borderColor: col, borderWidth: 1.1 }]}
                      xLabel="Frequency (in hertz)"
                      yLabel="Magnitude"
                      tooltipMode="nearest"
                      xTitle={(f) => `f = ${f.toFixed(1)} Hz`}
                      xMin={-200}
                      xMax={200}
                      yMin={0}
                      yMax={yMax}
                      height={100}
                    />
                  ));
                })()}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
