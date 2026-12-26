import { useState } from 'preact/hooks';
import { Icon } from './Icon';
import { t } from '../lib/i18n';
import { FILTER_FROM, matches } from '../lib/library-filter';
import type { SettingsPageKind } from '../nav';
import { AdaptiveEnergy } from './AdaptiveEnergy';
import { EnergyTarget, ProfileForm } from './ProfileForm';
import { FeatureList, General, MyFoods, MyRecipes, SavedMealsCard, SyncCard } from './Settings';
import { back, stack } from '../nav';
import { customFoods, recipes, templates } from '../state';
import { YourData } from './YourData';

const TITLE = {
  profile: 'settingsProfile',
  energy: 'settingsEnergy',
  features: 'settingsFeatures',
  library: 'settingsLibrary',
  data: 'settingsData',
} as const;

/** One page of Settings (M44), in the Settings tab; back (button or gesture) returns to the list. */
export default function SettingsPage({ page }: { page: SettingsPageKind }) {
  // Back names where it goes: another page when opened from one (Profil & mål → Energimål).
  const below = stack.value[stack.value.map((x) => x.kind).lastIndexOf('settings') - 1];
  return (
    <>
      <header class="page-head">
        <button class="btn icon quiet" aria-label={`${t('back')}: ${below?.kind === 'settings' ? t(TITLE[below.page]) : t('settings')}`} onClick={back}>
          <Icon name="back" />
        </button>
        <h2>{t(TITLE[page])}</h2>
      </header>
      <div>
        {page === 'profile' && <ProfileForm />}
        {page === 'energy' && (
          <>
            <EnergyTarget />
            <AdaptiveEnergy />
          </>
        )}
        {page === 'features' && <FeatureList />}
        {page === 'library' && <Library />}
        {page === 'data' && (
          <>
            <General />
            <SyncCard />
            <YourData />
          </>
        )}
      </div>
    </>
  );
}

/** Own foods, recipes and saved meals, with a filter once they are many (M61). */
function Library() {
  const [q, setQ] = useState('');
  const names = [...customFoods.value.filter((f) => !f.deleted).map((f) => f.sv), ...recipes.value.filter((r) => !r.deleted).map((r) => r.name), ...templates.value.map((m) => m.name)];
  const many = names.length >= FILTER_FROM;
  // Removed down to a few while filtering: everything shows again.
  const query = many ? q.trim() : '';
  return (
    <>
      {many && (
        <input
          class="library-filter"
          type="search"
          value={q}
          placeholder={t('libraryFilter')}
          aria-label={t('libraryFilter')}
          onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)}
        />
      )}
      {query && !names.some((n) => matches(n, query)) && <p class="muted center">{t('noResults')}</p>}
      <MyFoods query={query} />
      <MyRecipes query={query} />
      <SavedMealsCard query={query} />
    </>
  );
}
