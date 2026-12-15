"use client";
import { useEffect, useId, useRef } from "react";

const BALLS = 9;
const at = (i: number, turn: number) => {
  const a = (i / BALLS) * Math.PI * 2 + turn * 0.4; // the cage turns slower than the shaft
  return [100 + Math.cos(a) * 61, 100 + Math.sin(a) * 61].map((n) => n.toFixed(2));
};

/** A steel bearing that spins while the factory runs, and coasts to a stop when a machine does. */
export function Bearing({ running, className }: { running: boolean; className?: string }) {
  const id = useId().replace(/\W/g, ""); // unique per instance: a hidden copy must not own the gradients
  const svg = useRef<SVGSVGElement>(null);
  const motion = useRef({ turn: 0, speed: 0 });

  useEffect(() => {
    const el = svg.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const balls = [...el.querySelectorAll<SVGGElement>("[data-ball]")];
    const shaft = el.querySelector<SVGGElement>("[data-shaft]")!;
    const m = motion.current;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const target = running ? 1.5 : 0;
      m.speed += (target - m.speed) * dt * 1.1;
      m.turn += m.speed * dt;
      shaft.setAttribute("transform", `rotate(${((m.turn * 180) / Math.PI).toFixed(2)} 100 100)`);
      balls.forEach((b, i) => b.setAttribute("transform", `translate(${at(i, m.turn).join(" ")})`));
      if (running || m.speed > 0.005) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  return (
    <svg ref={svg} viewBox="0 0 200 200" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}-steel`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3f6fb" /><stop offset="0.35" stopColor="#9aa8c1" /><stop offset="0.55" stopColor="#dfe6f1" /><stop offset="1" stopColor="#62718f" />
        </linearGradient>
        <linearGradient id={`${id}-steel2`} x1="1" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#e8edf6" /><stop offset="0.5" stopColor="#8494b0" /><stop offset="1" stopColor="#c9d3e4" />
        </linearGradient>
        <radialGradient id={`${id}-ball`} cx="0.36" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#fff" /><stop offset="0.3" stopColor="#c8d2e4" /><stop offset="0.75" stopColor="#66758f" /><stop offset="1" stopColor="#2d3a56" />
        </radialGradient>
        <path id={`${id}-text`} d="M100 13.5a86.5 86.5 0 1 1 0 173a86.5 86.5 0 1 1 0 -173" />
      </defs>
      <circle cx="100" cy="100" r="86" fill="none" stroke={`url(#${id}-steel)`} strokeWidth="23" />
      <circle cx="100" cy="100" r="97" fill="none" stroke="#fff" strokeOpacity="0.5" />
      <circle cx="100" cy="100" r="61" fill="none" stroke="#0a1327" strokeWidth="28" />
      <circle cx="100" cy="100" r="74.5" fill="none" stroke="#4d5b78" strokeWidth="1.5" />
      <text fill="#3b4863" fontSize="9" fontWeight="600" letterSpacing="1.2" style={{ fontFamily: "var(--font-display)" }}>
        <textPath href={`#${id}-text`} startOffset="4%">6205  25×52×15</textPath>
      </text>
      <g data-shaft="">
        <circle cx="100" cy="100" r="40" fill="none" stroke={`url(#${id}-steel2)`} strokeWidth="17" />
        <circle cx="100" cy="100" r="48" fill="none" stroke="#fff" strokeOpacity="0.55" />
        <circle cx="100" cy="100" r="31.5" fill="none" stroke="#44526e" strokeWidth="1.5" />
        <path d="M96 62h8v7h-8z" fill="#33415e" />
      </g>
      {Array.from({ length: BALLS }, (_, i) => (
        <g key={i} data-ball="" transform={`translate(${at(i, 0).join(" ")})`}><circle r="12" fill={`url(#${id}-ball)`} /></g>
      ))}
    </svg>
  );
}
