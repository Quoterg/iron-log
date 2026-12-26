import { Icon } from './Icon';
import type { ComponentChildren } from 'preact';
import { t } from '../lib/i18n';
import { back } from '../nav';

/** Full-screen layer with a back button; closing goes through history (see nav.ts). */
export function Sheet({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <div class="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <header class="sheet-head">
        <button class="btn icon quiet" aria-label={t('back')} onClick={back}>
          <Icon name="back" />
        </button>
        <h2>{title}</h2>
      </header>
      {children}
    </div>
  );
}
