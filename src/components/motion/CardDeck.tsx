import type { ReactNode } from "react";
import { A11y, EffectCards, Keyboard, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/effect-cards";
import "swiper/css/pagination";

/** A hand of cards to flick through: touch, mouse, arrow keys or the dots. */
export function CardDeck({ children, label }: { children: ReactNode[]; label: string }) {
  return (
    <div className="min-w-0 overflow-x-clip px-4 lg:px-0">
      <Swiper
        className="landing-card-deck"
        modules={[EffectCards, Pagination, Keyboard, A11y]}
        effect="cards"
        grabCursor
        keyboard={{ enabled: true, onlyInViewport: true }}
        pagination={{ clickable: true }}
        cardsEffect={{ slideShadows: false, perSlideOffset: 9, perSlideRotate: 2 }}
        a11y={{ containerMessage: label }}
      >
        {children.map((child, index) => (
          <SwiperSlide key={index}>{child}</SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}
