import React from "react";

export default function Footer({ author = "Afaq Ahmad", year = new Date().getFullYear() }) {
  return (
    <footer className="flex min-h-[60px] shrink-0 items-center justify-center border-t border-white/5 bg-slate-950/60 px-6 py-4 text-sm text-slate-400">
      {/* On lg+ the sidebar (w-52 = 13rem) pushes this footer right,
          so shift the text left by half the sidebar width to center it on the full screen */}
      <div className="text-center lg:-translate-x-[6.5rem]">
        <p>
          Built by: <span className="font-semibold text-slate-200">{author}</span>
        </p>
        <p className="mt-0.5">
          © {year} All rights reserved
        </p>
      </div>
    </footer>
  );
}