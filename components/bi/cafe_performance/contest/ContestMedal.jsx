const medalColors = {
  1: ["#fff1ad", "#ffca58", "#d48c19", "#fbaf28"],
  2: ["#f2f7ff", "#bccade", "#76889f", "#94abc9"],
  3: ["#ffe9d4", "#eca977", "#a65327", "#c37b46"],
};

export default function ContestMedal({ place, className }) {
  const [shine, face, deep, side] = medalColors[place];
  return (
    <svg className={className} viewBox="0 0 124 126" fill="none" aria-hidden="true">
      <path d="M37 -8h25l7 42-19 14z" fill={deep} />
      <path d="M78 -9h23L72 48 53 41z" fill={side} />
      <path d="M85 -9h6L67 41h-6z" fill={shine} opacity=".65" />
      <circle cx="65" cy="68" r="36" fill={deep} />
      <circle cx="62" cy="64" r="36" fill={shine} />
      <circle cx="62" cy="64" r="32" fill={face} />
      <circle cx="62" cy="64" r="26" stroke={side} strokeWidth="2" />
      <path d="M28 52Q40 20 85 37L43 92Q24 78 28 52" fill={shine} opacity=".36" />
      <path d="M62 43l6 13 15 2-11 11 3 14-13-7-13 7 3-14-11-11 15-2z" fill={deep} />
      <path d="M62 43l6 13 15 2-21 6z" fill={side} />
      <path
        d="M20 24l2 8 8 2-8 2-2 8-2-8-8-2 8-2zM100 83l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"
        fill={place === 1 ? shine : side}
      />
    </svg>
  );
}
