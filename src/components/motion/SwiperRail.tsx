import { useState, type ReactNode } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { A11y, FreeMode, Mousewheel } from "swiper/modules";
import type { Swiper as SwiperInstance } from "swiper/types";
import "swiper/css";
import "swiper/css/free-mode";
import { ChevronLeft, ChevronRight } from "@/components/icons";

/** Edge-to-edge horizontal rail: drag, flick, trackpad, or the arrow buttons. */
export function SwiperRail({
  header,
  items,
  slideClassName,
  label,
}: {
  header: ReactNode;
  items: { key: string; node: ReactNode }[];
  slideClassName: string;
  label: string;
}) {
  const [swiper, setSwiper] = useState<SwiperInstance | null>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const sync = (s: SwiperInstance) => setEdge({ start: s.isBeginning, end: s.isEnd });
  const arrow =
    "grid h-10 w-10 place-items-center rounded-full bg-muted transition-[background-color,opacity] hover:bg-foreground/10 disabled:opacity-35";

  return (
    <section aria-label={label}>
      <div className="flex items-end justify-between gap-3">
        {header}
        {!(edge.start && edge.end) && (
          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              aria-label="Previous"
              disabled={edge.start}
              onClick={() => swiper?.slidePrev()}
              className={arrow}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next"
              disabled={edge.end}
              onClick={() => swiper?.slideNext()}
              className={arrow}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      <div className="-mx-4 mt-4 sm:-mx-6">
        <Swiper
          modules={[FreeMode, Mousewheel, A11y]}
          slidesPerView="auto"
          spaceBetween={16}
          slidesOffsetBefore={16}
          slidesOffsetAfter={16}
          breakpoints={{ 640: { slidesOffsetBefore: 24, slidesOffsetAfter: 24 } }}
          freeMode={{ enabled: true, sticky: true, momentumRatio: 0.7 }}
          mousewheel={{ forceToAxis: true }}
          onSwiper={(s) => {
            setSwiper(s);
            sync(s);
          }}
          onSlideChange={sync}
          onReachEnd={sync}
          onReachBeginning={sync}
          onFromEdge={sync}
          onSnapGridLengthChange={sync}
        >
          {items.map((item) => (
            <SwiperSlide key={item.key} className={slideClassName}>
              {item.node}
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </section>
  );
}
