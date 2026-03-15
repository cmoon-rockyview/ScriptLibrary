/**
 * components/TagBadge.tsx
 *
 * A small pill-shaped badge that displays a single tag.
 * Color is chosen from an 8-color palette based on the tag's first character,
 * so each tag consistently gets the same color across renders.
 */

import { TAG_COLORS } from '@/lib/constants';

interface TagBadgeProps {
  tag: string;
}

export default function TagBadge({ tag }: TagBadgeProps) {
  // Pick a stable color by hashing the tag's char codes
  const hash = tag.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const colorClass = TAG_COLORS[hash % TAG_COLORS.length];

  return (
    <span className={`inline-block border text-xs font-semibold px-3 py-1 rounded-full shadow-sm hover:shadow-md transition-all duration-200 ${colorClass}`}>
      {tag}
    </span>
  );
}
