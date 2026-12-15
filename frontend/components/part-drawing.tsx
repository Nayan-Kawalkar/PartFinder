import clsx from "clsx";
import type { Category, Specs } from "@/lib/types";

const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.75 } as const;
const thin = { fill: "none", stroke: "currentColor", strokeWidth: 0.9, opacity: 0.65 } as const;

function Dim({ x1, x2, y, from, label }: { x1: number; x2: number; y: number; from: number; label: string }) {
  return (
    <g className="dims">
      <path {...thin} d={`M${x1} ${from}V${y + 4}M${x2} ${from}V${y + 4}M${x1} ${y}H${x2}M${x1 + 5} ${y - 3}L${x1} ${y}l5 3M${x2 - 5} ${y - 3}L${x2} ${y}l-5 3`} />
      <text x={(x1 + x2) / 2} y={y + 13} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">{label}</text>
    </g>
  );
}

/** Round parts are drawn to their real proportions from the specs. */
function Ring({ inner, outer, balls }: { inner: number; outer: number; balls: boolean }) {
  const R = 50, r = (inner / outer) * R, cx = 105, cy = 60, mid = (R + r) / 2, gap = R - r;
  return (
    <>
      <circle {...line} cx={cx} cy={cy} r={R} />
      <circle {...line} cx={cx} cy={cy} r={r} />
      {balls ? (
        <>
          <circle {...thin} cx={cx} cy={cy} r={mid + gap * 0.22} /><circle {...thin} cx={cx} cy={cy} r={mid - gap * 0.22} />
          {Array.from({ length: 9 }, (_, i) => {
            const a = (i / 9) * Math.PI * 2 - Math.PI / 2;
            return <circle key={i} {...line} strokeWidth={1.2} cx={(cx + Math.cos(a) * mid).toFixed(2)} cy={(cy + Math.sin(a) * mid).toFixed(2)} r={(gap * 0.24).toFixed(2)} />;
          })}
        </>
      ) : <circle {...thin} cx={cx} cy={cy} r={r + 4} strokeDasharray="3 2" />}
      <path className="dims" {...thin} strokeDasharray="9 3 2 3" d={`M${cx - 58} ${cy}H${cx + 58}M${cx} 4V116`} />
      <text x={cx} y={cy - 4} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" stroke="var(--color-surface)" strokeWidth="4" paintOrder="stroke">⌀{inner}</text>
      <Dim x1={cx - R} x2={cx + R} y={125} from={64} label={`⌀${outer} mm`} />
    </>
  );
}

/** Square crops around the part itself, for small sizes where dimensions are unreadable. */
const THUMB: Record<Category, string> = {
  ball_bearing: "47 2 116 116", oil_seal: "47 2 116 116", contactor: "47 2 116 116", mcb: "47 2 116 116", v_belt: "12 -30 176 176", proximity_sensor: "27 -30 176 176",
};

export function PartDrawing({ category, specs, className, thumb }: { category: Category; specs: Specs; className?: string; thumb?: boolean }) {
  const n = (k: string) => Number(specs[k]);
  return (
    <svg viewBox={thumb ? THUMB[category] : "0 0 210 142"} className={clsx(className, thumb && "[&_.dims]:hidden [&_text]:hidden")} aria-hidden style={{ fontFamily: "var(--font-display)" }}>
      {category === "ball_bearing" && <Ring inner={n("inner_dia_mm")} outer={n("outer_dia_mm")} balls />}
      {category === "oil_seal" && <Ring inner={n("shaft_dia_mm")} outer={n("bore_dia_mm")} balls={false} />}
      {category === "v_belt" && (
        <>
          <path {...line} d="M55 22H145A36 36 0 0 1 145 94H55A36 36 0 0 1 55 22Z" /><path {...line} d="M55 32H145A26 26 0 0 1 145 84H55A26 26 0 0 1 55 32Z" />
          <path className="dims" {...thin} strokeDasharray="9 3 2 3" d="M8 58H192M55 12V104M145 12V104" />
          <path {...line} fill="var(--color-surface)" d="M84 46h32l-6 22H90z" />
          <text x="100" y="62" textAnchor="middle" fontSize="14" fontWeight="600" fill="currentColor">{specs.section}</text>
          <Dim x1={19} x2={181} y={118} from={62} label={`${specs.length_mm} mm`} />
        </>
      )}
      {category === "contactor" && (
        <>
          <path {...line} d="M62 10h86v100H62zM62 34h86M62 86h86M80 44h50v32H80z" />
          {[76, 105, 134].map((x) => <g key={x}><circle {...line} cx={x} cy={22} r={6} /><path {...thin} d={`M${x - 4} 18l8 8`} /><circle {...line} cx={x} cy={98} r={6} /><path {...thin} d={`M${x - 4} 94l8 8`} /></g>)}
          <text x="105" y="65" textAnchor="middle" fontSize="14" fontWeight="600" fill="currentColor">{specs.rated_current_a} A</text>
          <text x="105" y="130" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">{specs.coil_voltage}</text>
        </>
      )}
      {category === "mcb" && (
        <>
          {[51, 87, 123].map((x) => <g key={x}><path {...line} d={`M${x} 10h36v100H${x}zM${x} 30h36M${x} 90h36`} /><circle {...line} cx={x + 18} cy={20} r={5} /><circle {...line} cx={x + 18} cy={100} r={5} /><path {...line} d={`M${x + 11} 48h14v12H${x + 11}z`} /></g>)}
          <path {...line} strokeWidth={4} d="M62 48H148" />
          <text x="105" y="130" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">{specs.curve}{specs.rated_current_a} · {specs.poles}P</text>
        </>
      )}
      {category === "proximity_sensor" && (
        <>
          <path {...line} d="M30 40h12v36H30zM42 36h100v44H42zM142 46h14v24h-14zM156 58c20 0 16 26 44 24" />
          {Array.from({ length: 14 }, (_, i) => <path key={i} {...thin} d={`M${48 + i * 6.6} 36l-3 44`} />)}
          <path {...line} fill="var(--color-surface)" d="M74 28h12v60H74zM96 28h12v60H96z" />
          <Dim x1={42} x2={142} y={112} from={84} label={`${specs.thread}`} />
        </>
      )}
    </svg>
  );
}
