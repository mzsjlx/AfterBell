// Pure artwork from the PC shell. No dependency on the demo store.
export function DesktopRibbon() {
  return (
    <div className="pc-art" aria-hidden="true">
      <svg viewBox="0 0 900 125" preserveAspectRatio="none">
        <defs>
          <linearGradient id="pearl">
            <stop stopColor="white" stopOpacity="0" />
            <stop offset=".42" stopColor="#eef1fa" />
            <stop offset=".72" stopColor="#d6dded" />
            <stop offset=".88" stopColor="#fff6eb" />
            <stop offset=".93" stopColor="#e1e6f6" />
            <stop offset="1" stopColor="#ffefd9" />
          </linearGradient>
          <linearGradient id="rim">
            <stop stopColor="white" />
            <stop offset=".43" stopColor="#dee5f3" />
            <stop offset=".55" stopColor="#ffc97d" />
            <stop offset=".65" stopColor="white" />
            <stop offset=".86" stopColor="#b3c5de" />
            <stop offset="1" stopColor="#f7c184" />
          </linearGradient>
        </defs>
        <path
          d="M0 89 Q640 65 774 24 C871 -7 892 58 858 88 C882 34 770 75 637 76 L0 102Z"
          fill="url(#pearl)"
          stroke="#fff"
        />
        <path d="M0 102 Q570 85 771 62 Q917 42 833 107" stroke="url(#rim)" strokeWidth="2" fill="none" />
      </svg>
      <i />
    </div>
  );
}
