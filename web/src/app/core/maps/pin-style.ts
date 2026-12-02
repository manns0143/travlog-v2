import type { PinCategory } from '@travlog/shared';

// v1's categories, colours and icons. Static SVG strings: safe for innerHTML.
export const PIN_STYLE: Record<PinCategory, { label: string; color: string; icon: string }> = {
  sight: {
    label: 'Sight',
    color: '#FF3B30',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6.1 6.6.8-4.9 4.6 1.3 6.5L12 17.3l-5.9 3.2 1.3-6.5-4.9-4.6 6.6-.8z"/></svg>',
  },
  food: {
    label: 'Food',
    color: '#FF9500',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2h1.5v6h1V2H11v6h1V2h1.5v7a2.5 2.5 0 0 1-2 2.45V22h-2V11.45A2.5 2.5 0 0 1 7 9zm10 0c1.66 0 3 2.24 3 5v6h-2v9h-2V2z"/></svg>',
  },
  shop: {
    label: 'Shop',
    color: '#30B0C7',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7V6.5a5 5 0 0 1 10 0V7h3l-1 15H5L4 7zm2 0h6v-.5a3 3 0 0 0-6 0z"/></svg>',
  },
  hotel: {
    label: 'Hotel',
    color: '#AF52DE',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7v12h2v-3h14v3h2v-7a3 3 0 0 0-3-3h-7v5H5V7zm4.5 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/></svg>',
  },
};
