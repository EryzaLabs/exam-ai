import React, { useRef } from 'react';
import { router, usePathname, type Href } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { signOut } from 'firebase/auth';
import {
  BookOpen,
  Bookmark,
  ChartNoAxesColumn,
  CircleHelp,
  ClipboardList,
  Globe,
  Home,
  LibraryBig,
  LogOut,
  Moon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  User,
  X,
  Zap,
} from 'lucide-react';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useLanguage } from '@/context/language-context';
import { useAuth } from '@/context/auth-context';
import { useSub } from '@/context/subscription-context';
import { useWalkthrough } from '@/context/walkthrough-context';
import { auth } from '@/services/firebaseConfig';
import AstraLogo from '../chalkboard/AstraLogo';
import UserAvatar from '../chalkboard/UserAvatar';
import ExamSwitcher from '../chalkboard/ExamSwitcher';
import SpotlightTarget from '../SpotlightTarget';

type HeaderProps = {
  guest?: boolean;
  showChangeExam?: boolean;
  onChangeExam?: () => void;
};

export function StudyHeader({ guest, showChangeExam, onChangeExam }: HeaderProps) {
  const { user } = useAuth();
  const { isSubscribed } = useSub();
  const { isDark, toggleTheme } = useChalkboardTheme();
  const { t, toggleLang } = useLanguage();
  const { startWalkthrough } = useWalkthrough();
  const path = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLDialogElement>(null);
  const dismiss = () => {
    menu.current?.close();
    search.current?.close();
  };
  const open = (href: string) => {
    dismiss();
    router.navigate(href as Href);
  };
  useFocusEffect(
    React.useCallback(() => {
      const handleKey = (e: KeyboardEvent) => {
        if (!guest && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          dismiss();
          search.current?.showModal();
        }
      };
      window.addEventListener('keydown', handleKey);
      return () => {
        window.removeEventListener('keydown', handleKey);
        dismiss();
      };
    }, [guest]),
  );

  const items = [
    { href: '/', label: t('Home', 'होम'), Icon: Home },
    { href: '/test-list', label: t('Tests', 'टेस्ट'), Icon: ClipboardList },
    { href: '/practice', label: t('Practice', 'अभ्यास'), Icon: Zap },
    { href: '/daily-notes', label: t('Notes', 'नोट्स'), Icon: BookOpen },
    { href: '/books', label: t('Books', 'किताबें'), Icon: LibraryBig },
  ];
  const close = (
    <button type="button" className="as-icon" aria-label={t('Close', 'बंद करें')} onClick={dismiss}>
      <X size={20} />
    </button>
  );
  const theme = (
    <button className="as-icon" aria-label={t('Switch theme', 'थीम बदलें')} onClick={toggleTheme}>
      {isDark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
  return (
    <header className={'as-ui as-header' + (guest ? ' as-guest' : '')}>
      <div className="as-bar">
        <div className="as-brand">
          <button
            aria-label="Astra"
            onClick={() => (guest && onChangeExam ? onChangeExam() : open('/'))}
          >
            <AstraLogo variant="full" height={36} />
          </button>
          {!guest && (
            <SpotlightTarget id="exam-switcher">
              <ExamSwitcher />
            </SpotlightTarget>
          )}
          {showChangeExam && (
            <SpotlightTarget id="guest-change-exam">
              <button className="as-link" onClick={onChangeExam || (() => open('/'))}>
                {t('Change exam', 'परीक्षा बदलें')}
              </button>
            </SpotlightTarget>
          )}
        </div>
        {!guest && (
          <nav aria-label={t('Study', 'अध्ययन')}>
            {items.map(({ href, label, Icon }) => {
              const active = path === href || (href === '/books' && path.startsWith('/books/'));
              const link = (
                <a
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    open(href);
                  }}
                >
                  <Icon size={19} />
                  {label}
                </a>
              );
              return href === '/practice' ? (
                <SpotlightTarget key={href} id="nav-practice-side" style={{ height: '100%' }}>
                  {link}
                </SpotlightTarget>
              ) : (
                link
              );
            })}
          </nav>
        )}
        <div className="as-tools">
          {guest ? (
            <>
              <button className="as-guest-books as-link" onClick={() => open('/books')}>
                {t('Books', 'किताबें')}
              </button>
              {showChangeExam && (
                <button
                  aria-label={t('Take a tour', 'परिचय')}
                  className="as-icon as-tour"
                  onClick={() => startWalkthrough('guest')}
                >
                  <CircleHelp size={19} />
                </button>
              )}
              {theme}
            </>
          ) : (
            <>
              <SpotlightTarget id="top-search">
                <button
                  className="as-icon"
                  aria-label={t('Search tests', 'टेस्ट खोजें')}
                  title="Ctrl / ⌘ K"
                  onClick={() => search.current?.showModal()}
                >
                  <Search size={20} />
                </button>
              </SpotlightTarget>
              <SpotlightTarget id="nav-analytics-side">
                <button
                  className="as-icon as-analytics"
                  aria-label={t('Progress', 'प्रगति')}
                  onClick={() => open('/progress')}
                >
                  <ChartNoAxesColumn size={20} />
                </button>
              </SpotlightTarget>
            </>
          )}
          <button
            className="as-icon as-language"
            aria-label={t('Switch to Hindi', 'अंग्रेज़ी चुनें')}
            onClick={toggleLang}
          >
            <Globe size={17} />
            {t('EN', 'हिं')}
          </button>
          {!guest && (
            <SpotlightTarget id="nav-vidya-side">
              <button
                className="as-icon as-vidya"
                aria-label={t('Ask Vidya', 'विद्या से पूछें')}
                onClick={() => open('/assistant')}
              >
                <Sparkles size={18} />
              </button>
            </SpotlightTarget>
          )}
          {user ? (
            <button aria-label={t('Account', 'खाता')} onClick={() => menu.current?.showModal()}>
              <UserAvatar name={user.displayName || user.email} uri={user.photoURL} size={36} />
            </button>
          ) : (
            <button className="as-btn" onClick={() => open('/login')}>
              {t('Log in', 'लॉग इन')}
            </button>
          )}
        </div>
      </div>
      <dialog
        className="as-dialog"
        aria-label={t('Account', 'खाता')}
        ref={menu}
        onClick={(e) => {
          if (e.target === e.currentTarget) dismiss();
        }}
      >
        <div className="as-menu">
          <div className="as-between">
            <strong>{user?.displayName || t('My account', 'मेरा खाता')}</strong>
            {theme}
            {close}
          </div>
          <button onClick={() => open('/profile')}>
            <User />
            {t('Profile & settings', 'प्रोफ़ाइल एवं सेटिंग')}
          </button>
          <button onClick={() => open('/progress')}>
            <ChartNoAxesColumn />
            {t('Progress', 'प्रगति')}
          </button>
          <button onClick={() => open('/test-history')}>
            <ClipboardList />
            {t('Test history', 'टेस्ट इतिहास')}
          </button>
          <button onClick={() => open('/bookmarks')}>
            <Bookmark />
            {t('Bookmarks', 'बुकमार्क')}
          </button>
          <button onClick={() => open(isSubscribed ? '/custom-test' : '/premium')}>
            <SlidersHorizontal />
            {t('Build a custom test', 'कस्टम टेस्ट बनाएँ')}
          </button>
          <button onClick={() => open('/premium')}>
            <Zap />
            {t('Study plans', 'अध्ययन प्लान')}
          </button>
          <button
            onClick={() => {
              dismiss();
              router.navigate('/');
              startWalkthrough('home');
            }}
          >
            <CircleHelp />
            {t('Take a tour', 'परिचय')}
          </button>
          <button
            onClick={async () => {
              await signOut(auth);
              dismiss();
              router.replace('/');
            }}
          >
            <LogOut />
            {t('Log out', 'लॉग आउट')}
          </button>
        </div>
      </dialog>
      <dialog
        className="as-dialog"
        ref={search}
        aria-label={t('Search tests', 'टेस्ट खोजें')}
        onClick={(e) => {
          if (e.target === e.currentTarget) dismiss();
        }}
      >
        <form
          className="as-menu"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get('q') || '').trim();
            dismiss();
            router.push({ pathname: '/test-list', params: { q } });
          }}
        >
          <div className="as-between">
            <strong>{t('Search the test library', 'टेस्ट खोजें')}</strong>
            {close}
          </div>
          <input
            autoFocus
            name="q"
            type="search"
            aria-label={t('Test or topic', 'टेस्ट या विषय')}
            placeholder={t('Test, year or topic', 'टेस्ट, वर्ष या विषय')}
          />
          <button className="as-btn">
            <Search size={17} />
            {t('Search', 'खोजें')}
          </button>
          <button type="button" onClick={() => open('/test-list?category=full')}>
            {t('Full mocks', 'पूर्ण मॉक')}
          </button>
          <button type="button" onClick={() => open('/test-list?category=topic')}>
            {t('Topic tests', 'विषय टेस्ट')}
          </button>
          <button type="button" onClick={() => open('/practice')}>
            {t('Explore practice topics', 'अभ्यास विषय देखें')}
          </button>
        </form>
      </dialog>
    </header>
  );
}
