'use client';

import { credit } from '@/app/lib/simulations/defs/credit';
import { Runner, type RunnerProps } from '../Runner';

export default function Run(props: RunnerProps) {
  const definition = credit.find((d) => d.slug === props.slug);
  return definition ? <Runner definition={definition} {...props} /> : null;
}
