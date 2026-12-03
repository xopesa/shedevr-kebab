import type { ReactNode } from 'react';

export function FullScreenMessage({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-hint">{text}</p>
      {action}
    </div>
  );
}
