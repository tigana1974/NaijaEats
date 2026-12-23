import { forwardRef, useId, type SVGProps } from "react";

export type IconProps = Omit<
  SVGProps<SVGSVGElement>,
  "ref" | "children" | "dangerouslySetInnerHTML"
> & {
  size?: number | string;
};

/** Wraps static Solar markup in an <svg> that sizes and colours like lucide did. */
export function icon(name: string, markup: string) {
  const html = { __html: markup };
  const hasIds = markup.includes(' id="');
  const Icon = forwardRef<SVGSVGElement, IconProps>(function SolarIcon(
    // The stroke weight is part of the drawing, so old strokeWidth props are dropped.
    { size = 24, className, strokeWidth: _strokeWidth, ...rest },
    ref,
  ) {
    // Masks are looked up by id, so each copy needs its own: if they shared one and
    // the first copy were display:none, every other copy would lose its mask.
    const uid = useId().replace(/\W/g, "");
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden={rest["aria-label"] ? undefined : true}
        focusable="false"
        {...rest}
        className={className}
        dangerouslySetInnerHTML={
          hasIds ? { __html: markup.replace(/( id="|url\(#)/g, (prefix) => prefix + uid) } : html
        }
      />
    );
  });
  Icon.displayName = name;
  return Icon;
}
