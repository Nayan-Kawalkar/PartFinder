import type { ReactNode } from "react";
import { Bearing } from "./bearing";

/** The front door: shared by /login and /demo. */
export function Entry({ intro, children }: { intro: string; children: ReactNode }) {
  return (
    <main className="on-panel relative isolate flex min-h-dvh flex-col justify-center overflow-hidden bg-panel px-5 py-10 text-white lg:px-20">
      <Bearing running className="absolute -right-20 -top-20 -z-10 size-80 lg:-right-24 lg:top-1/2 lg:size-[30rem] lg:-translate-y-1/2 xl:-right-20 xl:size-[46rem]" />
      <div className="mt-52 flex max-w-xl flex-col gap-8 lg:mt-0 lg:max-w-lg">
        <div>
          <h1 className="display text-6xl lg:text-8xl">PartFinder</h1>
          <p className="mt-3 max-w-md text-xl text-panel-muted">{intro}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
