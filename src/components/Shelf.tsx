import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ShelfProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  /** Card width (Tailwind classes applied to each child wrapper) */
  itemClassName?: string;
}

/**
 * Horizontally scrolling row of cards with arrow buttons (desktop) and
 * native touch scrolling (mobile).
 */
export const Shelf: React.FC<ShelfProps> = ({
  title,
  subtitle,
  action,
  children,
  itemClassName = 'w-[9.5rem] sm:w-44 xl:w-48',
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const update = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    update();
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update, children]);

  const scrollBy = (dir: 1 | -1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };

  const items = React.Children.toArray(children);

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-4 px-1">
        <div className="min-w-0">
          <h3 className="text-lg md:text-[22px] font-extrabold text-white tracking-tight truncate">{title}</h3>
          {subtitle && <p className="text-xs md:text-[13px] text-neutral-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {action}
          <div className="hidden md:flex items-center gap-1.5 ml-1">
            <button
              onClick={() => scrollBy(-1)}
              disabled={!canLeft}
              title="Geri"
              className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-white flex items-center justify-center disabled:opacity-30 disabled:hover:bg-white/[0.07] transition-colors cursor-pointer disabled:cursor-default"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => scrollBy(1)}
              disabled={!canRight}
              title="İleri"
              className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-white flex items-center justify-center disabled:opacity-30 disabled:hover:bg-white/[0.07] transition-colors cursor-pointer disabled:cursor-default"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollerRef}
        onScroll={update}
        className="flex gap-1 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-1 -mx-1"
      >
        {items.map((child, i) => (
          <div key={(React.isValidElement(child) && child.key) || i} className={`shrink-0 snap-start ${itemClassName}`}>
            {child}
          </div>
        ))}
      </div>
    </section>
  );
};
