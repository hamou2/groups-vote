import React from 'react';

export default function SiteFooter() {
  return (
    <footer className="mt-10 border-t border-border/70 bg-card/60">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-4 py-6 text-center">
        <p className="font-heading text-sm font-bold text-primary">Groups vote</p>
        <p className="text-xs text-muted-foreground">تصويتات أقسام الامتياز</p>
        <p className="max-w-md text-[11px] leading-relaxed text-muted-foreground">
          الأسبقية للي يحجز الأول، والأماكن محدودة. كل الحجوزات بتتأكد على السيرفر.
        </p>
        <p className="mt-1 text-[10px] font-semibold tracking-wide text-muted-foreground">
          Designed by HamouComputer
        </p>
      </div>
    </footer>
  );
}