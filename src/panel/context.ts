import { createContext, useContext } from 'react';
import type { PlaceMap, Profile, WorldValues } from '../atlas/data';
import type { Route } from '../atlas/route';
import type { Loaded } from '../atlas/useFile';
import type { Almanac } from '../data/almanac';
import type { Place } from '../types/country';

/** What every part of the figures beside the map can read and change. */
export interface PanelState {
  route: Route;
  country: Place;
  profile: Profile;
  /** Regions, towns and sites. They arrive after the profile. */
  map?: PlaceMap;
  almanac?: Record<string, Almanac>;
  /** Addresses of the towns, in the order of `map.towns` */
  towns: string[];
  /** The statistic that is open, and its figures for all countries */
  stat?: string;
  onStat: (id?: string) => void;
  world: Loaded<WorldValues>;
  /** Countries that the reader added to the charts */
  compare: string[];
  onCompare: (codes: string[]) => void;
  /** What the map shows, and a way to change it */
  view: string;
  pick?: string;
  onShow: (view: string, pick?: string) => void;
  onOutline: (region?: number) => void;
  /** Moves the map to a point and marks it */
  onLocate: (at: [lng: number, lat: number], name: string) => void;
  /** The page is written once, when the site is built. It leaves out what depends on the current time. */
  still?: boolean;
}
export const PanelContext = createContext<PanelState | null>(null);
export function usePanel() {
  const state = useContext(PanelContext);
  if (!state) throw new Error('This part belongs inside the panel.');
  return state;
}
