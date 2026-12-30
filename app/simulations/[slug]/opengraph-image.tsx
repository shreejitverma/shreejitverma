import { notFound } from 'next/navigation';
import { findSimulation } from '@/app/lib/simulations/catalog';
import { OG_SIZE } from '../../open-source/og-card';
import { simulationCard } from '../og-card';

export const alt = 'Interactive finance simulation by Shreejit Verma';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const entry = findSimulation((await params).slug);
  if (!entry) notFound();
  return simulationCard(entry);
}
