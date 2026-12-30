'use client';

import { yields } from '@/app/lib/simulations/defs/yields';
import { Runner, type RunnerProps } from '../Runner';

export default function Run(props: RunnerProps) {
  const definition = yields.find((d) => d.slug === props.slug);
  return definition ? <Runner definition={definition} {...props} /> : null;
}
