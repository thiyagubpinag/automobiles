// Logo: a gear (the workshop) with a rupee sign (the revenue) in the middle.
export default function Logo({ size = 44 }) {
  const teeth = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Garage Ledger logo">
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill="url(#logo-bg)" />
      {teeth.map((deg) => (
        <rect key={deg} x="21" y="5.5" width="6" height="8" rx="1.8" fill="#fff" transform={`rotate(${deg} 24 24)`} />
      ))}
      <circle cx="24" cy="24" r="14" fill="#fff" />
      <circle cx="24" cy="24" r="10" fill="#0b1f4d" />
      <text x="24" y="29.5" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fbbf24" fontFamily="system-ui, sans-serif">
        ₹
      </text>
    </svg>
  );
}
