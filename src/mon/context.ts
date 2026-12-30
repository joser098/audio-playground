import { createContext, useContext, type Dispatch } from 'react';
import type { MonAction } from './model/reducer';
import type { MonWorld } from './model/types';

export const MonCtx = createContext<{
  w: MonWorld;
  dispatch: Dispatch<MonAction>;
  dxTab: string;
  setDxTab: (id: string) => void;
} | null>(null);
export const useMon = () => useContext(MonCtx)!;
