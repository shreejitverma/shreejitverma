'use client';

import { portfolio } from '@/app/lib/simulations/defs/portfolio';
import { Runner, type RunnerProps } from '../Runner';

export default function Run(props: RunnerProps) {
  const definition = portfolio.find((d) => d.slug === props.slug);
  return definition ? <Runner definition={definition} {...props} /> : null;
}
