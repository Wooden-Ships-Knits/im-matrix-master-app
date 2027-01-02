/** Photo Station's own mark, as it looks in the Dock and the taskbar. */
export default function PhotoStationIcon() {
  return (
    <svg className="ps-icon" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#1b1a18" />
      <circle cx="32" cy="33" r="14.5" fill="none" stroke="#fff" strokeWidth="5" />
      <circle cx="32" cy="33" r="5" fill="#86a4ff" />
      <rect x="40" y="12" width="10" height="5" rx="2.5" fill="#fff" opacity=".85" />
    </svg>
  );
}
