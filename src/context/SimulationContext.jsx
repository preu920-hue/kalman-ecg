/* eslint-disable react-refresh/only-export-components */
import { createContext, useMemo, useRef, useState } from "react";
import {
  loadRecord, makeNoise, runKalman, metrics, KALMAN_DEFAULTS, steadyGain,
  dft, periodogram, magnitudeSpectrum, spectrogram,
} from "../utils/ecg";

export const SimulationContext = createContext();

/* The dropdowns only change the "selection". Nothing is generated until the matching button
   is pressed: Load Signal → Load Noise → Apply Kalman Filter. Each button commits the selection. */
export const SimulationProvider = ({ children }) => {
  /* selections shown in the controls */
  const [selRecord, setSelRecord] = useState("103");
  const [selNoise, setSelNoise] = useState("pli");
  const [selLevel, setSelLevel] = useState(1);
  const [selKf, setSelKf] = useState({ ...KALMAN_DEFAULTS });

  /* committed values used for computation (null = not generated yet) */
  const [record, setRecord] = useState(null);
  const [noiseCfg, setNoiseCfg] = useState(null);
  const [kf, setKf] = useState(null);
  const [shown, setShown] = useState([]); // Step-4 results shown, in click order (they accumulate)
  const [scrollTo, setScrollTo] = useState(null);

  const [showInstruction, setShowInstruction] = useState(false);
  const buttonRef = useRef(null);
  const instructionPanelRef = useRef(null);

  const goTo = (id) => setScrollTo({ id, t: Date.now() });

  const loadSignal = () => {
    setRecord(selRecord);
    setNoiseCfg(null);
    setKf(null);
    setShown([]);
    goTo("signal");
  };
  const loadNoise = () => {
    setNoiseCfg({ kind: selNoise, level: selLevel });
    setKf(null);
    setShown([]);
    goTo("noise");
  };
  const applyKalman = () => {
    setKf({ ...selKf });
    setShown([]);
    goTo("kalman");
  };
  const showAnalysis = (key) => {
    setShown((l) => (l.includes(key) ? l : [...l, key]));
    goTo(["snr", "mse", "prd"].includes(key) ? "metrics" : key);
  };

  const resetAll = () => {
    setSelRecord("103");
    setSelNoise("pli");
    setSelLevel(1);
    setSelKf({ ...KALMAN_DEFAULTS });
    setRecord(null);
    setNoiseCfg(null);
    setKf(null);
    setShown([]);
    setScrollTo(null);
  };

  const ecg = useMemo(() => (record ? loadRecord(record) : null), [record]);
  const noise = useMemo(() => (noiseCfg ? makeNoise(noiseCfg.kind, noiseCfg.level, 1) : null), [noiseCfg]);
  const x = useMemo(() => (ecg && noise ? ecg.d.map((v, i) => v + noise[i]) : null), [ecg, noise]);
  const kal = useMemo(() => (x && kf ? runKalman(x, kf) : null), [x, kf]);
  const Kss = kf ? steadyGain(kf.Q, kf.R) : null;
  const perf = useMemo(() => (kal ? { before: metrics(ecg.d, x), after: metrics(ecg.d, kal.y) } : null), [kal, ecg, x]);

  // frequency-domain results are computed only when asked for
  const needSpec = kal && (shown.includes("psd") || shown.includes("mag"));
  const spectra = useMemo(() => {
    if (!needSpec) return null;
    const Xn = dft(x), Xk = dft(kal.y);
    return { psdNoisy: periodogram(Xn), psdKal: periodogram(Xk), magNoisy: magnitudeSpectrum(Xn), magKal: magnitudeSpectrum(Xk) };
  }, [needSpec, x, kal]);
  const wantSpec = shown.includes("spec");
  const specs = useMemo(() => (kal && wantSpec ? { noisy: spectrogram(x), kal: spectrogram(kal.y) } : null), [kal, wantSpec, x]);

  const value = {
    selRecord, setSelRecord, selNoise, setSelNoise, selLevel, setSelLevel, selKf, setSelKf,
    record, noiseCfg, kf, shown,
    loadSignal, loadNoise, applyKalman, showAnalysis, resetAll, scrollTo,
    showInstruction, setShowInstruction, buttonRef, instructionPanelRef,
    ecg, noise, x, kal, Kss, perf, spectra, specs,
  };

  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>;
};
