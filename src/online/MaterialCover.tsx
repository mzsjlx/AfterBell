import type { MaterialItem } from './material-api';
import './material-cover.css';

export function MaterialCover({ item, large }: {
  item: Pick<MaterialItem, 'title' | 'format'>; large?: boolean;
}) {
  const tone = [...item.title].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 4;
  return <span className="pc-book" aria-hidden="true" data-wide={!!large} data-tone={tone}>
    <svg viewBox="0 0 200 100" preserveAspectRatio="none">
      <path d="M0 86 Q55 100 120 58 T230 49 V110 H0" fill="white" opacity=".33"/>
      <path d="M0 86 Q55 100 120 58 T230 49 M50 107 Q74 103 124 74 T230 73" fill="none" stroke="#fff" strokeWidth="1.25"/>
      <path d="M0 101 Q57 109 108 75 T205 68 Q160 49 97 94 T0 116" fill="white" opacity=".58"/>
    </svg>
    <span>{item.title}</span>
  </span>;
}
