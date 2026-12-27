import Image from 'next/image'

/**
 * Sensiba's SOC 2 Type 2 badge, exactly as issued. The firm's use guidelines
 * allow no change to its form, colour or layout, so it is only ever scaled.
 * This is the white variant: dark backgrounds only. The badge may be shown for
 * fifteen months from the report date (2026-12-22), so it comes off, or is
 * replaced by the next report's badge, before 2028-03-22.
 */
export const SOC2_BADGE = {
  src: '/images/logos/sensiba-soc2-type2-white-h.png',
  width: 535,
  height: 250,
  alt: 'Sensiba SOC 2 Type 2 badge',
} as const

export default function Soc2Badge({
  className = 'h-12 w-auto',
}: {
  className?: string
}) {
  return (
    <Image
      src={SOC2_BADGE.src}
      alt={SOC2_BADGE.alt}
      width={SOC2_BADGE.width}
      height={SOC2_BADGE.height}
      className={className}
    />
  )
}
