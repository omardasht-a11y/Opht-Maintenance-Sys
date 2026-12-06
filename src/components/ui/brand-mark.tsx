/**
 * Opht Maintenance Pro geometric mark: concentric optical lens rings with
 * calibrated reticle ticks inspired by ophthalmic slit-lamp & OCT optics.
 */
export function BrandMark({
  className = "h-8 w-8",
  variant = "dark",
}: {
  className?: string;
  variant?: "dark" | "light";
}) {
  const outer = variant === "light" ? "#FFFFFF" : "#0B2545";
  const accent = variant === "light" ? "#2DD4BF" : "#0F766E";
  const subtle = variant === "light" ? "rgba(255,255,255,0.35)" : "rgba(11,37,69,0.25)";

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="9"
        stroke={subtle}
        strokeWidth="1.5"
      />
      {/* Outer optical lens aperture */}
      <circle cx="18" cy="18" r="10.5" stroke={outer} strokeWidth="1.75" />
      {/* Inner calibrated iris ring */}
      <circle cx="18" cy="18" r="5" stroke={accent} strokeWidth="1.75" />
      {/* Center focal point */}
      <circle cx="18" cy="18" r="1.75" fill={accent} />
      {/* Reticle alignment ticks */}
      <path
        d="M18 4.5V8M18 28V31.5M4.5 18H8M28 18H31.5"
        stroke={accent}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
