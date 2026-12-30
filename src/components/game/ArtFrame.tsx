'use client';

// The painting on a cream "gallery wall", with a mono caption above it.
export default function ArtFrame({
  src, caption, aside, blurPx = 0, alt = 'Mystery painting',
}: {
  src: string;
  caption?: string;
  aside?: React.ReactNode;
  /** Practice mode blurs in the browser; the daily game sends pre-blurred images. */
  blurPx?: number;
  alt?: string;
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-cream p-3 sm:p-5">
      {(caption || aside) && (
        <div className="flex items-center justify-between mb-3">
          {caption ? <span className="label">{caption}</span> : <span />}
          {aside}
        </div>
      )}
      <div className="relative h-[46vh] min-h-[260px] max-h-[520px] overflow-hidden rounded-[var(--radius-ctl)] bg-[#efe9dc]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={src}
          src={src}
          alt={alt}
          draggable={false}
          className="absolute inset-0 m-auto max-h-full max-w-full object-contain shadow-[0_10px_30px_rgba(25,25,25,.18)] transition-[filter] duration-500"
          style={blurPx ? { filter: `blur(${blurPx}px)`, transform: 'scale(1.04)' } : undefined}
        />
      </div>
    </div>
  );
}
