import { useRef } from "react";
import {
  Chart as ChartJS,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  SubTitle,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";
import zoomPlugin from "chartjs-plugin-zoom";

ChartJS.register(LinearScale, PointElement, LineElement, Title, SubTitle, Tooltip, Legend, Filler, zoomPlugin);

/* bright, clearly distinguishable colours used across the simulation */
export const COLORS = {
  desired: "#16a34a", // green  – clean ECG d(n)
  noise: "#ef4444", // red    – noise v(n)
  noisy: "#f59e0b", // amber  – corrupted ECG x(n)
  kalman: "#2563eb", // blue   – Kalman output d̂(n)
  gain: "#9333ea", // purple – Kalman gain
  grey: "#6b7280",
};

const defaultX = (x) => `Sample ${Math.round(x)}`;
const fmt = (v) => (Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) >= 1 ? v.toFixed(3) : v.toFixed(4));

/* One chart card in the LMS-template style: white card, bold title, legend at the bottom,
   tooltips, mouse-wheel zoom / drag pan on x, and a "Reset zoom" button. */
export const ChartCard = ({
  title, subtitle, datasets, xLabel, yLabel, height = 170,
  xMin, xMax, yMin, yMax, legendFilter, children,
  tooltipMode = "index", xTitle = defaultX, yUnit = "", zoom = true,
}) => {
  const ref = useRef(null);
  const data = {
    datasets: datasets.map((d) => ({ pointRadius: 0, pointHoverRadius: 4, borderWidth: 1.6, tension: 0, fill: false, ...d })),
  };

  const options = {
    responsive: true,
    animation: false,
    parsing: false,
    normalized: true,
    interaction: { mode: tooltipMode, intersect: false, axis: "x" },
    plugins: {
      legend: {
        display: true,
        position: "bottom",
        labels: { boxWidth: 18, boxHeight: 3, font: { size: 12 }, filter: legendFilter || ((item) => !item.text.startsWith("_")) },
      },
      title: { display: true, text: title, font: { size: 14, weight: "bold" }, color: "#111", padding: { bottom: subtitle ? 4 : 10 } },
      subtitle: subtitle ? { display: true, text: subtitle, color: "#555", font: { size: 12 }, padding: { bottom: 8 } } : { display: false },
      tooltip: {
        backgroundColor: "rgba(17,24,39,0.92)",
        padding: 9,
        boxPadding: 4,
        usePointStyle: true,
        filter: (item) => !item.dataset.label.startsWith("_") && !item.dataset.noTip,
        callbacks: {
          title: (items) => (items.length ? xTitle(items[0].parsed.x) : ""),
          label: (ctx) => ` ${ctx.dataset.label}: ${fmt(ctx.dataset.tip ? ctx.dataset.tip(ctx.parsed) : ctx.parsed.y)}${yUnit}`,
        },
      },
      zoom: zoom
        ? { pan: { enabled: true, mode: "x" }, zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: "x" } }
        : undefined,
    },
    scales: {
      x: { type: "linear", min: xMin, max: xMax, title: { display: true, text: xLabel, font: { weight: "bold" } }, grid: { color: "rgba(0,0,0,0.06)" } },
      y: { type: "linear", min: yMin, max: yMax, title: { display: true, text: yLabel, font: { weight: "bold" } }, grid: { color: "rgba(0,0,0,0.06)" } },
    },
  };

  return (
    <div style={{ background: "white", borderRadius: 10, padding: "0.9rem 1.2rem 0.7rem", boxShadow: "0 2px 12px rgba(0,0,0,0.08)", marginTop: "1rem", position: "relative" }}>
      {zoom && (
        <button type="button" onClick={() => ref.current?.resetZoom()} style={resetBtn} title="Undo mouse-wheel zoom and drag">
          ⟲ Reset zoom
        </button>
      )}
      <Line ref={ref} data={data} options={options} height={height} />
      {children}
    </div>
  );
};

const resetBtn = {
  position: "absolute", top: 10, right: 12, background: "#f4f6f8", border: "1px solid #c9c9ca",
  borderRadius: 5, padding: "2px 8px", fontSize: 11.5, cursor: "pointer", color: "#263746", zIndex: 2,
};

export const SectionTitle = ({ children, note }) => (
  <div style={{ marginTop: "1.4rem", textAlign: "left" }}>
    <h3 style={{ color: "rgb(29 116 128)", fontSize: "1.05rem" }}>{children}</h3>
    {note && <div style={{ color: "#444", fontSize: "0.85rem", lineHeight: 1.45 }}>{note}</div>}
  </div>
);
