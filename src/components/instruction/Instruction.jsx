import styles from "./instruction.module.css";

const sec = (bg, border) => ({ margin: "1rem 0 1.25rem", padding: "1rem", background: bg, borderLeft: `4px solid ${border}`, borderRadius: "6px" });
const h2 = (color) => ({ fontSize: "1.05rem", color, margin: "0 0 0.5rem" });

export const Instruction = () => (
  <div className={styles.box}>
    <div className={styles.container}>
      <div className={styles.card}>
        <h1>ECG Denoising using Kalman Filter</h1>

        <section style={sec("#eef7f4", "#16805a")}>
          <h2 style={h2("#175b45")}>Instructions</h2>
          <p style={{ margin: "0 0 0.5rem", fontSize: "0.92rem", lineHeight: 1.5 }}>
            Work from Step 1 to Step 4 in the left panel. Each step unlocks after you press the button of the step before it.
          </p>
          <ol style={{ margin: "0 0 0 1.25rem", lineHeight: 1.65 }}>
            <li>
              <b>Step 1: Load Signal.</b> Select a record in <b>Signal preset</b> and click <b>Load Signal</b>.
              <br />Observe: the clean ECG with its P wave, QRS complex and T wave.
            </li>
            <li>
              <b>Step 2: Add Noise.</b> Select a <b>Noise type</b> and a <b>Noise level</b>, then click <b>Load Noise</b>.
              <br />Observe: how the noisy ECG (amber) differs from the original (green).
            </li>
            <li>
              <b>Step 3: Kalman Filter.</b> Select <b>Q</b> and <b>R</b> (keep the defaults the first time) and click <b>Apply Kalman Filter</b>.
              <br />Observe: how close the filtered ECG (blue) is to the original, and how the Kalman gain settles.
            </li>
            <li>
              <b>Step 4: Performance Analysis.</b> Click <b>SNR</b>, <b>MSE</b> and <b>PRD</b> to fill the results table, then click{" "}
              <b>PSD</b>, <b>Spectrogram</b> and <b>Magnitude Response</b>.
              <br />Observe: higher SNR and lower MSE and PRD after filtering, and a smaller noise peak in the plots.
            </li>
            <li>
              <b>Repeat.</b> Change the noise type, level or Q/R and press that step's button again. Click <b>Reset</b> at the top to start over.
            </li>
          </ol>
        </section>

        <section style={sec("#eef3fb", "#2563eb")}>
          <h2 style={h2("#1d4f91")}>Using the graphs</h2>
          <ul style={{ margin: "0 0 0 1.25rem", lineHeight: 1.6, fontSize: "0.92rem" }}>
            <li>
              <b>Colours:</b> green = original, amber = noisy, blue = Kalman filtered. Click a legend item to hide or show a signal.
            </li>
            <li>
              <b>Kalman gain:</b> purple = weight on the new measurement, grey = weight on the prediction.
            </li>
            <li>
              <b>PSD and Spectrogram:</b> less power (lower curve, darker colour) at the noise frequency after filtering means less noise.
            </li>
            <li>
              <b>Magnitude Response:</b> noise shows as sharp peaks (±50 Hz for powerline). Compare the same peaks in the noisy and filtered
              plots: a lower peak after filtering means the noise is reduced.
            </li>
            <li>
              <b>Tools:</b> hover to read values, mouse wheel to zoom, drag to pan, <b>Reset zoom</b> to restore.
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
);
