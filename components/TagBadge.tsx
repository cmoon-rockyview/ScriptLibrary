/**
 * components/TagBadge.tsx
 *
 * A small pill-shaped badge that displays a single tag.
 *
 * Props:
 *   tag — the tag text to display (e.g. "auth", "users", "dba")
 *
 * Usage:
 *   <TagBadge tag="auth" />
 *
 * This is a "presentation component" — it only handles display,
 * no logic or state. Very simple on purpose.
 */

interface TagBadgeProps {
  tag: string;
}

export default function TagBadge({ tag }: TagBadgeProps) {
  return (
    <span className="inline-block bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium px-2.5 py-0.5 rounded-full">
      {tag}
    </span>
  );
}
