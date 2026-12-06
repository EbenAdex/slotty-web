"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getActiveBanners, HomepageBannerDto } from "@/lib/slotty-discovery";

export function HomeBanners() {
  const [banners, setBanners] = useState<HomepageBannerDto[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let active = true;
    getActiveBanners()
      .then((items) => {
        if (active) setBanners(items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (banners.length === 0) return null;

  const current = banners[activeIndex % banners.length];

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#0f0f0f]">
      <div className="relative min-h-[220px] sm:min-h-[280px] flex items-end p-6 sm:p-8">
        {current.imageUrl && (
          <img
            src={current.imageUrl}
            alt={current.title}
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#070707] via-[#070707]/65 to-transparent" />

        <div className="relative z-10 max-w-2xl space-y-2.5">
          <span className="inline-block rounded-full border border-[#9ee04a]/40 bg-[#9ee04a]/15 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-[#9ee04a]">
            Featured on Slotty
          </span>
          <h2 className="text-xl sm:text-3xl font-black tracking-tight text-white">
            {current.title}
          </h2>
          {current.subtitle && (
            <p className="text-xs sm:text-sm text-white/75">{current.subtitle}</p>
          )}
          {current.ctaUrl && (
            <div className="pt-1">
              <Link
                href={current.ctaUrl}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
              >
                <span>{current.ctaLabel || "Explore Now"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>

      {banners.length > 1 && (
        <div className="relative z-10 flex items-center gap-1.5 px-6 pb-4">
          {banners.map((b, idx) => (
            <button
              key={b.id}
              type="button"
              aria-label={`Banner ${idx + 1}`}
              onClick={() => setActiveIndex(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === activeIndex ? "w-6 bg-[#9ee04a]" : "w-2 bg-white/30"
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}