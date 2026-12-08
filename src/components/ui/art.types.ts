export type ArtColor = 'primary' | 'warning' | 'success' | 'danger' | 'neutral';

export const ART_COLOR_CLASS: Record<ArtColor, string> = {
  primary: 'art-primary',
  warning: 'art-warning',
  success: 'art-success',
  danger: 'art-danger',
  neutral: '',
};
