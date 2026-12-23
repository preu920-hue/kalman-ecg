import { useContext } from "react";
import { SimulationContext } from "../../context/SimulationContext";
import { RECORDS, NOISES, LEVELS, Q_OPTIONS, R_OPTIONS } from "../../utils/ecg";
import styles from "./rightPanel.module.css";

const fmtE = (v) => String(v);

/* label on top, full-width dropdown, grey note below (same style as Steps 1 and 2).
   Fixed parameters are shown as a locked dropdown with a single option. */
const Field = ({ label, value, options, onChange, disabled, note }) => (
  <div className={styles.fieldCol}>
    <label className={styles.ddLabel}>{label}</label>
    {options ? (
      <select className={styles.dd} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
        {options.map((o) => (
          <option key={o} value={o}>{fmtE(o)}{o === 1e-3 && label.startsWith("Process") ? " (default)" : o === 1e-2 && label.startsWith("Measurement") ? " (default)" : ""}</option>
        ))}
      </select>
    ) : (
      <select className={`${styles.dd} ${styles.ddFixed}`} value={value} disabled title="Fixed parameter">
        <option value={value}>{value}</option>
      </select>
    )}
    {note && <div className={styles.note}>{note}</div>}
  </div>
);

/* small "i" icon with a hover / focus tooltip */
export const Tip = ({ text }) => (
  <span className={styles.tip} tabIndex={0} aria-label={text}>
    i<span className={styles.tipText}>{text}</span>
  </span>
);

/* organised description: one line per heading */
const Info = ({ rows }) => (
  <div className={styles.info}>
    {rows.map(([k, v]) => (
      <div key={k} className={styles.infoRow}>
        <span className={styles.infoKey}>{k}</span>
        <span>{v}</span>
      </div>
    ))}
  </div>
);

const NOTE = {
  Q: "How fast the ECG may change: larger Q follows the input (sharper peaks, more noise), smaller Q smooths more.",
  A: "Predicts each sample from the previous one (A = 1: next sample ≈ previous).",
  Bu: "No outside input drives the ECG, so this term is zero.",
  d0: "Starting estimate: the first noisy sample, so the output starts without a jump.",
  P0: "Uncertainty of the starting estimate; it only affects the first few samples.",
  R: "Assumed measurement noise: larger R removes more noise but flattens the peaks, smaller R keeps the output close to the input.",
  H: "The measurement is the ECG plus noise (x = d + v), so H = 1.",
};

const ANALYSES = [
  { id: "snr", label: "SNR" },
  { id: "mse", label: "MSE" },
  { id: "prd", label: "PRD" },
  { id: "psd", label: "PSD" },
  { id: "spec", label: "Spectrogram" },
  { id: "mag", label: "Magnitude Response" },
];

export const RightPanel = () => {
  const {
    selRecord, setSelRecord, selNoise, setSelNoise, selLevel, setSelLevel, selKf, setSelKf,
    record, noiseCfg, kf, shown,
    loadSignal, loadNoise, applyKalman, showAnalysis,
  } = useContext(SimulationContext);

  const s2 = !!record, s3 = !!noiseCfg, s4 = !!kf;
  const k = (patch) => setSelKf((c) => ({ ...c, ...patch }));

  return (
    <div className={styles.rightPanelContainer}>
      <div className={styles.right}>
        {/* Step 1 */}
        <div className={styles.box}>
          <h3>Step 1: Load Signal</h3>
          <label className={styles.ddLabel}>Signal preset</label>
          <select className={styles.dd} value={selRecord} onChange={(e) => setSelRecord(e.target.value)}>
            {RECORDS.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
          <Info rows={[["Signal sample", RECORDS.find((r) => r.id === selRecord).sample], ["Duration", "10 seconds"]]} />
          <div className={styles.buttonContainer}>
            <button type="button" onClick={loadSignal}>Load Signal</button>
          </div>
        </div>

        {/* Step 2 */}
        <div className={`${styles.box} ${s2 ? "" : styles.locked}`}>
          <h3>Step 2: Add Noise</h3>
          <label className={styles.ddLabel}>
            Noise type <Tip text="Powerline: 50 Hz ripple from the mains supply. Baseline wander: slow drift below 1 Hz from breathing and movement. Muscle artifact: random 20–180 Hz fuzz from muscle activity." />
          </label>
          <select className={styles.dd} value={selNoise} disabled={!s2} onChange={(e) => setSelNoise(e.target.value)}>
            {NOISES.map((n) => (
              <option key={n.id} value={n.id} title={n.effect}>{n.label}</option>
            ))}
          </select>
          <label className={styles.ddLabel}>
            Noise level <Tip text="Sets the strength (amplitude) of the selected noise. For comparison, the R-peaks of these ECGs are about 1–2 mV high." />
          </label>
          <select className={styles.dd} value={selLevel} disabled={!s2} onChange={(e) => setSelLevel(Number(e.target.value))}>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>
          {!s2 && <div className={styles.note}>Load the signal in Step 1 first.</div>}
          <div className={styles.buttonContainer}>
            <button type="button" disabled={!s2} onClick={loadNoise}>Load Noise</button>
          </div>
        </div>

        {/* Step 3 */}
        <div className={`${styles.box} ${s3 ? "" : styles.locked}`}>
          <h3>Step 3: Kalman Filter Parameters</h3>

          <div className={styles.stage} style={{ borderColor: "#2563eb" }}>
            <div className={styles.stageTitle} style={{ color: "#1d4ed8" }}>A. Time Update (Prediction)</div>
            <div className={styles.eq}>
              d<sub>k</sub><sup>−</sup> = A·d̂<sub>k−1</sub> + B·u<sub>k</sub>
              <br />
              P<sub>k</sub><sup>−</sup> = A·P<sub>k−1</sub>·Aᵀ + Q
            </div>
            <Field label="Process noise Q" value={selKf.Q} options={Q_OPTIONS} disabled={!s3} onChange={(v) => k({ Q: v })}
              note={NOTE.Q} />
            <Field label="State transition A (fixed)" value="1" note={NOTE.A} />
            <Field label="Control input B·u (fixed)" value="0" note={NOTE.Bu} />
            <Field label="Initial state d₀ (fixed)" value="x(0)" note={NOTE.d0} />
            <Field label="Initial error covariance P₀ (fixed)" value="1" note={NOTE.P0} />
          </div>

          <div className={styles.stage} style={{ borderColor: "#16a34a" }}>
            <div className={styles.stageTitle} style={{ color: "#15803d" }}>B. Measurement Update (Correction)</div>
            <div className={styles.eq}>
              K<sub>k</sub> = P<sub>k</sub><sup>−</sup>Hᵀ(HP<sub>k</sub><sup>−</sup>Hᵀ + R)<sup>−1</sup>
              <br />
              d̂<sub>k</sub> = d<sub>k</sub><sup>−</sup> + K<sub>k</sub>(x<sub>k</sub> − H·d<sub>k</sub><sup>−</sup>)
              <br />
              P<sub>k</sub> = (1 − K<sub>k</sub>H)·P<sub>k</sub><sup>−</sup>
            </div>
            <Field label="Measurement noise R" value={selKf.R} options={R_OPTIONS} disabled={!s3} onChange={(v) => k({ R: v })}
              note={NOTE.R} />
            <Field label="Observation model H (fixed)" value="1" note={NOTE.H} />
          </div>

          {!s3 && <div className={styles.note}>Add noise in Step 2 first.</div>}
          <div className={styles.buttonContainer}>
            <button type="button" disabled={!s3} onClick={applyKalman}>Apply Kalman Filter</button>
          </div>
        </div>

        {/* Step 4 */}
        <div className={`${styles.box} ${s4 ? "" : styles.locked}`}>
          <h3>Step 4: Performance Analysis</h3>
          <div className={styles.note}>Each button adds its result on the right; earlier results stay visible for comparison.</div>
          <div className={styles.groupLabel}>Time-domain metrics</div>
          <div className={styles.grid3}>
            {ANALYSES.slice(0, 3).map((a) => (
              <button key={a.id} type="button" disabled={!s4} className={shown.includes(a.id) ? styles.active : ""} onClick={() => showAnalysis(a.id)}>
                {a.label}
              </button>
            ))}
          </div>
          <div className={styles.groupLabel}>Frequency-domain analysis</div>
          <div className={styles.grid3}>
            {ANALYSES.slice(3).map((a) => (
              <button key={a.id} type="button" disabled={!s4} className={shown.includes(a.id) ? styles.active : ""} onClick={() => showAnalysis(a.id)}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
