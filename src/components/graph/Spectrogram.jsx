import { useEffect, useRef } from "react";

/* Viridis colour map (matplotlib anchors) */
const VIRIDIS = [
  [68, 1, 84], [72, 35, 116], [64, 67, 135], [52, 94, 141], [41, 120, 142],
  [32, 144, 140], [34, 167, 132], [68, 190, 112], [121, 209, 81], [189, 222, 38], [253, 231, 37],
];
/* Parula-like map (MATLAB default) */
const PARULA = [
  [53, 42, 135], [15, 92, 221], [18, 125, 216], [7, 156, 207], [21, 177, 180],
  [89, 189, 140], [165, 190, 107], [225, 185, 82], [252, 206, 46], [249, 251, 14],
];
const REDS = [[255, 255, 255], [254, 224, 210], [252, 187, 161], [252, 146, 114], [251, 106, 74], [239, 59, 44], [203, 24, 29], [153, 0, 13], [103, 0, 13]];
const MAPS = { parula: PARULA, viridis: VIRIDIS, reds: REDS };
const colourOf = (map) => (u) => {
  const x = Math.min(1, Math.max(0, u)) * (map.length - 1);
  const i = Math.min(map.length - 2, Math.floor(x));
  const f = x - i;
  return map[i].map((c, j) => Math.round(c + f * (map[i + 1][j] - c)));
};

/* Spectrogram image (time on x, frequency on y) with an absolute dB/Hz colour bar.
   spec = { frames: Float32Array[] (dB/Hz per frequency), times, freqs }. vMin/vMax shared between plots. */
export const Spectrogram = ({ spec, title, subtitle, vMin, vMax, tMax = 10, fMax = 180, mark50 = true, cmap = "parula", cbLabel = "Power/frequency (dB/Hz)", cbStep = 10 }) => {
  const colour = colourOf(MAPS[cmap]);
  const ref = useRef(null);
  const W = 470, H = 330;
  const M = { l: 56, r: 80, t: 48, b: 46 };

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !spec) return;
    const { frames, times, freqs } = spec;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr;
    cv.height = H * dpr;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);

    const nT = frames.length;
    const pw = W - M.l - M.r, ph = H - M.t - M.b;
    // time axis = extent of the frames (like MATLAB: 8 segments of 2.2 s cover 0.56–9.44 s)
    const dt = nT > 1 ? times[1] - times[0] : 1;
    const tLo = times[0] - dt / 2, tHi = times[nT - 1] + dt / 2;
    const xOf = (t) => M.l + (pw * (t - tLo)) / (tHi - tLo);
    const yOf = (f) => M.t + ph * (1 - f / fMax);
    // one image row per screen pixel (× dpr); each row shows the strongest FFT bin that falls in it,
    // so a narrow line such as 50 Hz is never lost when 513 bins are squeezed into ~240 pixels
    const rows = Math.round(ph * dpr);
    const df = freqs[1] - freqs[0];
    const off = document.createElement("canvas");
    off.width = nT;
    off.height = rows;
    const octx = off.getContext("2d");
    const img = octx.createImageData(nT, rows);
    for (let r = 0; r < rows; r++) {
      // ±1 pixel row, so the 1.8 Hz wide 50 Hz line is drawn about 3 pixels thick
      const fTop = fMax * (1 - (r - 1) / rows), fBot = fMax * (1 - (r + 2) / rows);
      let k0 = Math.max(0, Math.round(fBot / df)), k1 = Math.min(freqs.length - 1, Math.round(fTop / df));
      if (k1 < k0) k1 = k0;
      for (let m = 0; m < nT; m++) {
        let v = -Infinity;
        for (let k = k0; k <= k1; k++) v = Math.max(v, frames[m][k]);
        const [cr, cg, cb] = colour((v - vMin) / (vMax - vMin));
        const p = (r * nT + m) * 4;
        img.data[p] = cr; img.data[p + 1] = cg; img.data[p + 2] = cb; img.data[p + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.beginPath();
    ctx.rect(M.l, M.t, pw, ph);
    ctx.clip();
    ctx.drawImage(off, 0, 0, nT, rows, M.l, M.t, pw, ph);
    if (mark50) {
      ctx.strokeStyle = cmap === "reds" ? "rgba(0,0,0,0.7)" : "rgba(255,255,255,0.9)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(M.l + pw - 18, yOf(50));
      ctx.lineTo(M.l + pw, yOf(50));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    ctx.strokeStyle = "#333";
    ctx.lineWidth = 1;
    ctx.strokeRect(M.l, M.t, pw, ph);
    ctx.fillStyle = "#111";
    ctx.font = "12px system-ui, Arial";
    ctx.textAlign = "center";
    for (let t = Math.ceil(tLo); t <= Math.floor(tHi); t += 1) {
      const x = xOf(t);
      ctx.beginPath(); ctx.moveTo(x, M.t + ph); ctx.lineTo(x, M.t + ph + 5); ctx.stroke();
      ctx.fillText(String(t), x, M.t + ph + 18);
    }
    ctx.textAlign = "right";
    for (let f = 0; f <= fMax; f += 20) {
      const y = yOf(f);
      ctx.beginPath(); ctx.moveTo(M.l - 5, y); ctx.lineTo(M.l, y); ctx.stroke();
      ctx.fillText(String(f), M.l - 8, y + 4);
    }
    ctx.font = "bold 13px system-ui, Arial";
    ctx.textAlign = "center";
    ctx.fillText("Time (s)", M.l + pw / 2, H - 8);
    ctx.save();
    ctx.translate(14, M.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Frequency (Hz)", 0, 0);
    ctx.restore();
    ctx.font = "bold 14px system-ui, Arial";
    ctx.fillText(title, W / 2, 18);
    if (subtitle) {
      ctx.font = "12px system-ui, Arial";
      ctx.fillStyle = "#555";
      ctx.fillText(subtitle, W / 2, 36);
      ctx.fillStyle = "#111";
    }

    // colour bar
    const cbx = W - M.r + 14, cbw = 14;
    for (let i = 0; i < ph; i++) {
      const [r, g, b] = colour(1 - i / ph);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(cbx, M.t + i, cbw, 1.5);
    }
    ctx.strokeStyle = "#333";
    ctx.strokeRect(cbx, M.t, cbw, ph);
    ctx.fillStyle = "#111";
    ctx.font = "11px system-ui, Arial";
    ctx.textAlign = "left";
    for (let v = Math.ceil(vMin / cbStep) * cbStep; v <= vMax; v += cbStep) {
      const y = M.t + (ph * (vMax - v)) / (vMax - vMin);
      ctx.fillText(String(v), cbx + cbw + 3, y + 4);
    }
    ctx.save();
    ctx.translate(W - 6, M.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillText(cbLabel, 0, 0);
    ctx.restore();
  }, [spec, title, subtitle, vMin, vMax, tMax, fMax, mark50, cmap, cbLabel, cbStep]);

  return (
    <div style={{ background: "white", borderRadius: 8, padding: "0.6rem", boxShadow: "0 2px 12px rgba(0,0,0,0.08)", marginTop: "1rem" }}>
      <canvas ref={ref} style={{ width: "100%", height: "auto", aspectRatio: `${W} / ${H}`, display: "block" }} />
    </div>
  );
};
