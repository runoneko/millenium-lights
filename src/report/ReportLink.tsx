import { lazy, Suspense, useState } from 'react';
import type { ReactNode } from 'react';
import type { Preset } from './options';
// The form (and its styles) load only when someone opens it: no cost for normal visitors.
const ReportIssue = lazy(() => import('./ReportIssue'));
export function ReportLink({ preset, label = 'Report an issue', className = 'report-link', getToken, icon }:
  { preset?: Preset; label?: string; className?: string; icon?: ReactNode; getToken?: () => Promise<string | null | undefined> }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">{icon}{label}</button>
    {open && <Suspense fallback={null}><ReportIssue preset={preset} getToken={getToken} onClose={() => setOpen(false)} /></Suspense>}
  </>;
}
