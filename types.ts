
export interface FilterConfig {
  id: number;
  name: string;
  year: string;
  cssFilter: string;
  overlayClass?: string;
}

export interface CapturedPhoto {
  id: number;
  dataUrl: string;
  filter: FilterConfig;
  timestamp: string;
  hasLightLeak: boolean;
}

export enum AppState {
  START = 'START',
  LOADING = 'LOADING',
  SHOOTING = 'SHOOTING',
  COLLAGE = 'COLLAGE'
}
