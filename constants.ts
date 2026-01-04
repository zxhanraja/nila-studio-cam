
import { FilterConfig } from './types';

export const FILTERS: FilterConfig[] = [
  { id: 1, name: 'PORTRA 400', year: 'NLA_92', cssFilter: 'sepia(0.1) saturate(1.4) contrast(1.1) brightness(1.05)' },
  { id: 2, name: 'EKTAR 100', year: 'NLA_94', cssFilter: 'contrast(1.3) saturate(1.6) brightness(0.95) hue-rotate(5deg)' },
  { id: 3, name: 'GOLD 200', year: 'NLA_98', cssFilter: 'sepia(0.2) contrast(1.05) brightness(1.1) saturate(1.2)' },
  { id: 4, name: 'ILFORD HP5', year: 'NLA_90', cssFilter: 'grayscale(1) contrast(1.4) brightness(1.0)' },
  { id: 5, name: 'ULTRAMAX', year: 'NLA_95', cssFilter: 'sepia(0.05) saturate(2.2) brightness(1.05) contrast(1.1)' },
  { id: 6, name: 'FUJI 400H', year: 'NLA_99', cssFilter: 'hue-rotate(340deg) saturate(1.2) brightness(1.02) contrast(1.1) sepia(0.1)' },
];

// Cute satisfying electronic shutter click
export const SHUTTER_SOUND_URL = 'https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3';
