const CONTROLS: { keyGroups: string[][]; action: string }[] = [
  {
    keyGroups: [
      ['W', 'A', 'S', 'D'],
      ['↑', '←', '↓', '→'],
    ],
    action: 'move',
  },
  { keyGroups: [['R']], action: 'restart' },
  { keyGroups: [['Esc']], action: 'menu' },
];

export default function ControlsHint() {
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-(--text-muted)">
      {CONTROLS.map(({ keyGroups, action }) => (
        <span key={action} className="flex items-center gap-1">
          {keyGroups.map((keys, i) => (
            <span key={keys.join()} className="flex items-center gap-1">
              {i > 0 && <span className="px-0.5">/</span>}
              {keys.map((k) => (
                <kbd
                  key={k}
                  className="min-w-6 rounded border border-current px-1.5 py-0.5 text-center font-sans text-xs"
                >
                  {k}
                </kbd>
              ))}
            </span>
          ))}
          <span className="ml-1">{action}</span>
        </span>
      ))}
    </p>
  );
}
