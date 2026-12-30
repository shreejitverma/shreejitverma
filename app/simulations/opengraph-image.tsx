import { OG_SIZE } from '../open-source/og-card';
import { hubCard } from './og-card';

export const alt = 'Interactive finance simulations by Shreejit Verma';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return hubCard();
}
