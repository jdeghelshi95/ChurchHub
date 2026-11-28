import type { Guide } from '@/lib/types';
import { ConfirmButton } from './ui/ConfirmButton';

/** One how-to guide: an optional YouTube video and written steps. */
export function GuideCard({ guide, onRemove }: { guide: Guide; onRemove?: () => void }) {
  return (
    <article className="grid gap-3 border-t border-gray-100 pt-4 first:border-0 first:pt-0 dark:border-white/5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-gray-900 dark:text-white">{guide.title}</h3>
        {onRemove && <ConfirmButton variant="link" className="text-rose-600 dark:text-rose-400" confirmLabel="Tap again to remove" onConfirm={onRemove}>Remove</ConfirmButton>}
      </div>
      {guide.video && (
        <iframe
          className="aspect-video w-full rounded-xl bg-black"
          src={`https://www.youtube-nocookie.com/embed/${guide.video}`}
          title={guide.title}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      )}
      {guide.note && <p className="text-sm whitespace-pre-line text-gray-700 dark:text-gray-300">{guide.note}</p>}
    </article>
  );
}
