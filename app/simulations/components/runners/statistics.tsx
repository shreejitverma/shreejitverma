'use client';

import { statistics } from '@/app/lib/simulations/defs/statistics';
import { Runner, type RunnerProps } from '../Runner';

export default function Run(props: RunnerProps) {
  const definition = statistics.find((d) => d.slug === props.slug);
  return definition ? <Runner definition={definition} {...props} /> : null;
}
