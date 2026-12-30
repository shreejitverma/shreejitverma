'use client';

import { corporate } from '@/app/lib/simulations/defs/corporate';
import { Runner, type RunnerProps } from '../Runner';

export default function Run(props: RunnerProps) {
  const definition = corporate.find((d) => d.slug === props.slug);
  return definition ? <Runner definition={definition} {...props} /> : null;
}
