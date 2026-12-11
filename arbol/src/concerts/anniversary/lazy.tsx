import { Suspense, lazy } from 'react';
import { ANNIVERSARIES } from '../../config';
import type { Diary, Show } from '../domain';

// Flag off (the default): nothing here is rendered and the anniversary code is never downloaded.
const A = ANNIVERSARIES ? lazy(() => import('./Anniversaries').then((m) => ({ default: m.Anniversaries }))) : null;
const O = ANNIVERSARIES ? lazy(() => import('./OnThisDay').then((m) => ({ default: m.OnThisDay }))) : null;
export const AnniversariesSlot = ({ actor, diary, group, page, version }: { actor: string; diary: Diary; group: string; page: number; version: number }) =>
  A ? <Suspense fallback={null}><A actor={actor} diary={diary} group={group} page={page} version={version} /></Suspense> : null;
export const OnThisDaySlot = ({ rows }: { rows: Show[] }) => (O ? <Suspense fallback={null}><O rows={rows} /></Suspense> : null);
