import { useContext } from "react";
import styles from "./topPanel.module.css";
import { SimulationContext } from "../../context/SimulationContext.jsx";

export const TopPanel = () => {
  const { showInstruction, setShowInstruction, buttonRef, resetAll } = useContext(SimulationContext);

  return (
    <div className={styles.Container}>
      <div className={styles.panelContainer}>
        <h1>ECG Denoising using Kalman Filter</h1>
        <div className={styles.buttonContainer}>
          <button ref={buttonRef} className={styles.panelButton} onClick={() => setShowInstruction(!showInstruction)}>
            <span className={styles.buttonIcon}>ℹ️</span>
            Instructions
          </button>
          <button className={styles.panelButton} onClick={resetAll}>
            <span className={styles.buttonIcon}>↺</span>
            Reset
          </button>
        </div>
      </div>
    </div>
  );
};
