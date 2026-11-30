import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  HomeAudience,
  HomeCalculator,
  HomeContact,
  HomeExperience,
  HomeFaq,
  HomeField,
  HomeFooter,
  HomeHero,
  HomeHowItWorks,
  HomeLoader,
  HomeNav,
  HomePlatform,
  HomeSources,
  HomeStart,
  HomeVoice,
  useHomeIntro,
} from '../features/home';

export function HomePage() {
  const { t, i18n } = useTranslation();
  const { progress, phase, reducedMotion } = useHomeIntro();

  // biome-ignore lint/correctness/useExhaustiveDependencies: i18n.resolvedLanguage garante o título atualizado ao trocar pt-BR/en.
  useEffect(() => {
    const previous = document.title;
    document.title = t('home.pageTitle');
    return () => { document.title = previous; };
  }, [t, i18n.resolvedLanguage]);

  return (
    <div className="home-page">
      <HomeLoader progress={progress} phase={phase} />
      <HomeNav ready={phase !== 'loading'} />
      <main aria-busy={phase === 'loading'}>
        <HomeHero ready={phase !== 'loading'} />
        <HomeExperience ready={phase !== 'loading'} reducedMotion={reducedMotion} />
        <HomeStart />
        <HomeCalculator />
        <HomeField />
        <HomeHowItWorks reducedMotion={reducedMotion} />
        <HomePlatform />
        <HomeAudience />
        <HomeVoice />
        <HomeContact />
        <HomeFaq />
        <HomeSources />
      </main>
      <HomeFooter />
    </div>
  );
}
