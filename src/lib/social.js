// dealox social profiles. A VITE_SOCIAL_* env variable overrides the default.
export const SOCIAL_LINKS = [
  {
    key: 'instagram',
    label: 'Instagram',
    href: import.meta.env.VITE_SOCIAL_INSTAGRAM || 'https://www.instagram.com/dealox2?utm_source=qr',
  },
  {
    key: 'facebook',
    label: 'Facebook',
    href: import.meta.env.VITE_SOCIAL_FACEBOOK || 'https://www.facebook.com/share/1A749TfNDc/?mibextid=wwXIfr',
  },
  {
    key: 'tiktok',
    label: 'TikTok',
    href: import.meta.env.VITE_SOCIAL_TIKTOK || '',
  },
].filter((s) => s.href);
