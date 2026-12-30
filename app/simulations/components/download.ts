// Client-side file exports. Nothing is sent to a server.

import type { AnyDefinition, Result, Values } from '@/app/lib/simulations/types';
import { chartData } from './Charts';

const fileName = (name: string, extension: string) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)}.${extension}`;

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPng(svgId: string, name: string) {
  const svg = document.getElementById(svgId);
  if (!(svg instanceof SVGSVGElement)) return;
  const styles = getComputedStyle(document.documentElement);
  const { width, height } = svg.viewBox.baseVal;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  copy.setAttribute('font-family', 'Helvetica, Arial, sans-serif');
  // A standalone image cannot see the page's CSS variables.
  const markup = new XMLSerializer().serializeToString(copy).replace(/var\((--[\w-]+)\)/g, (_, variable: string) => styles.getPropertyValue(variable).trim());
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [width * 2, height * 2];
    const context = canvas.getContext('2d');
    if (!context) return;
    context.fillStyle = styles.getPropertyValue('--card').trim();
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => blob && save(blob, fileName(name, 'png')));
  };
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

// Quotes a cell, and defuses text that a spreadsheet would run as a formula.
export function csvCell(value: unknown): string {
  if (typeof value === 'number') return String(value);
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) && !/^-?[\d.,]+%?$/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function resultCsv(title: string, url: string, definition: AnyDefinition, values: Values, result: Result): string {
  const lines: unknown[][] = [[title], [url], [], ['Inputs']];
  for (const [id, field] of Object.entries(definition.inputs)) {
    if (field.when && !field.when(values)) continue;
    const value = values[id];
    if (field.kind === 'csv') lines.push([field.label, value ? 'Your data' : 'Synthetic sample']);
    else if (Array.isArray(value) && field.kind === 'rows') { lines.push([field.label, ...Object.values(field.columns).map((c) => c.label)]); for (const row of value) lines.push(['', ...Object.keys(field.columns).map((k) => row[k])]); }
    else lines.push([field.label + (field.kind === 'number' && field.unit === 'percent' ? ' (%)' : ''), field.kind === 'choice' ? field.options[String(value)] : value]);
  }
  lines.push([], ['Results']);
  for (const m of [result.headline, ...result.metrics]) lines.push([m.label, m.value ?? '']);
  for (const table of result.tables ?? []) lines.push([], [table.title], table.columns.map((c) => c.label), ...table.rows);
  for (const chart of result.charts ?? []) { const data = chartData(chart); lines.push([], [`Chart: ${chart.title}`], data.columns.map((c) => c.label), ...data.rows); }
  return lines.map((line) => line.map(csvCell).join(',')).join('\r\n');
}

// The byte-order mark makes Excel read the file as UTF-8.
export const downloadCsv = (name: string, csv: string) => save(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }), fileName(name, 'csv'));
