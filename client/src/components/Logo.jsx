export default function Logo({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="0.55" stopColor="#6366f1" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#logo-g)" />
      <g stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.9">
        <line x1="10" y1="11" x2="21" y2="9" />
        <line x1="10" y1="11" x2="15" y2="21" />
        <line x1="21" y1="9" x2="15" y2="21" />
        <line x1="21" y1="9" x2="23.5" y2="19" />
        <line x1="15" y1="21" x2="23.5" y2="19" />
      </g>
      <g fill="#fff">
        <circle cx="10" cy="11" r="2.6" />
        <circle cx="21" cy="9" r="2.1" />
        <circle cx="15" cy="21" r="3" />
        <circle cx="23.5" cy="19" r="1.8" />
      </g>
    </svg>
  );
}
