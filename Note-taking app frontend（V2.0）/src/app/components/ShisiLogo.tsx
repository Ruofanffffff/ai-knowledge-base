export const SHISI_S_PATH =
  'M79 37 C72 25 51 25 42 36 C34 46 41 55 58 60 C75 65 87 70 79 83 C71 95 48 95 40 83';

export function ShisiLogoMark({
  size = 42,
  gradientId = 'sGradMark',
}: {
  size?: number;
  gradientId?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5B5BD6" />
          <stop offset=".55" stopColor="#7577F2" />
          <stop offset="1" stopColor="#63B3FF" />
        </linearGradient>
      </defs>
      <path
        d={SHISI_S_PATH}
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="7.8"
        strokeLinecap="round"
      />
      <circle cx="87" cy="27" r="4.8" fill="#E8A23D" />
    </svg>
  );
}
