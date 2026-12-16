"use client";
import { useState, type ReactNode } from "react";

/** A photo that may be missing or fail to load (an expired signed URL, no signal). Shows `fallback` instead of a broken image. */
export function Photo({ src, alt, className, fallback = null }: { src: string | null | undefined; alt: string; className?: string; fallback?: ReactNode }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || src === broken) return fallback;
  // eslint-disable-next-line @next/next/no-img-element -- data URLs and short-lived signed URLs, nothing for next/image to optimise
  return <img src={src} alt={alt} className={className} decoding="async" onError={() => setBroken(src)} />;
}
