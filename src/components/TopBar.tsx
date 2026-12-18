import React, { useState, useEffect, useRef } from 'react';
import { BrandLogo } from './BrandLogo';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { formatSnapshotTime, isValidSnapshotTimestamp } from '../domain/time';
import { Clock, Globe, User, LogOut, Sun, Moon, Layers, Database } from 'lucide-react';

interface TopBarProps {
  username: string;
  layerNameZh?: string;
  layerNameJa?: string;
  snapshotTimeJst?: string;
  onLogout: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ username, layerNameZh, layerNameJa, snapshotTimeJst, onLogout }) => {
  const { lang, toggleLang, t } = useI18n();
  const { theme, toggleTheme, tokens } = useTheme();
  const isJa = lang === 'ja-JP';
  const [jstTime, setJstTime] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const formatted = new Intl.DateTimeFormat('ja-JP', {
        timeZone: 'Asia/Tokyo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).format(now);
      setJstTime(formatted);
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="flex h-[68px] w-full shrink-0 items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-5 select-none">
      {/* Left: Official Brand Logo, Title & Location */}
      <div className="flex items-center space-x-3.5">
        <BrandLogo size="md" />
        <h1 className="text-2xl font-bold tracking-wide text-[var(--text-primary)] leading-tight whitespace-nowrap">
          {t('appTitle')}
        </h1>
        {(layerNameZh || layerNameJa) && (
          <div className="hidden lg:flex items-center space-x-1.5 pl-1.5 text-sm text-[var(--text-muted)] whitespace-nowrap">
            <Layers className="h-4 w-4 shrink-0 text-[var(--accent-working-text)]" />
            <span>{lang === 'ja-JP' ? (layerNameJa ?? layerNameZh) : (layerNameZh ?? layerNameJa)}</span>
          </div>
        )}
      </div>

      {/* Right: Business Snapshot Time (Primary) -> System Clock (Secondary) -> Language Toggle -> User Icon */}
      <div className="flex items-center space-x-2.5">
        {/* 1. Business Snapshot Timestamp (visually prioritized over system clock, Section 6.1) */}
        <div
          data-testid="topbar-snapshot-time"
          className="hidden md:flex h-9 items-center space-x-1.5 rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] px-3 text-sm leading-none whitespace-nowrap"
          title={isJa ? '現在の業務データ基準時点（すべての統計・経過時間の基準）' : '当前业务数据快照时点（所有统计与持续时长均以此为准）'}
        >
          <Database className="h-3.5 w-3.5 shrink-0 text-[var(--accent-working-text)]" />
          <span className="text-xs font-semibold text-[var(--accent-working-text)]">
            {isJa ? 'データ時点' : '数据时点'}
          </span>
          <span className="font-mono font-bold text-[var(--text-primary)]">
            {isValidSnapshotTimestamp(snapshotTimeJst)
              ? formatSnapshotTime(snapshotTimeJst, lang, 'full')
              : (isJa ? 'データ更新日時不明' : '数据时点未知')}
          </span>
        </div>

        {/* 2. System Current Time (secondary) */}
        <div
          data-testid="topbar-jst-clock"
          className="hidden xl:flex h-9 items-center space-x-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 text-xs leading-none text-[var(--text-muted)] whitespace-nowrap"
          title={isJa ? '現在のシステム時刻（日本標準時）' : '系统当前现实时间（仅供参考，不参与业务计算）'}
        >
          <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <span>{isJa ? '現在' : '系统'}</span>
          <span className="font-mono text-[var(--text-secondary)]">{jstTime}</span>
        </div>

        {/* 2. Language Switch (theme-blue globe icon + single-char target language) */}
        <button
          type="button"
          data-testid="topbar-lang-toggle"
          onClick={toggleLang}
          className="inline-flex h-9 items-center justify-center space-x-1.5 whitespace-nowrap rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 text-[15px] leading-none font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)]"
          title={lang === 'zh-CN' ? '切换到日本語' : '中文に切り替え'}
          aria-label={lang === 'zh-CN' ? '切换到日本語' : '中文に切り替え'}
        >
          <Globe className="h-4 w-4 shrink-0 text-[var(--accent-working-text)]" />
          <span className="leading-none">{lang === 'zh-CN' ? '中' : '日'}</span>
        </button>

        {/* 3. User Icon & Right-Aligned Dropdown Panel */}
        <div ref={menuContainerRef} className="relative">
          <button
            type="button"
            data-testid="topbar-user-menu-btn"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={isJa ? 'ユーザーメニュー' : '用户菜单'}
            title={username}
            onClick={() => setMenuOpen(prev => !prev)}
            className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              menuOpen
                ? 'border-[var(--accent-working)] bg-[var(--accent-working)] text-[var(--text-on-accent)]'
                : 'border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] text-[var(--accent-working-text)] hover:border-[var(--accent-working)]'
            }`}
          >
            <User className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              data-testid="topbar-user-menu-panel"
              style={{ boxShadow: tokens.ui.floatingShadow }}
              className="absolute right-0 top-full z-50 mt-2 w-60 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] py-1.5 text-sm text-[var(--text-primary)]"
            >
              {/* Item 1: Profile / Current Logged-in Username */}
              <div className="border-b border-[var(--border-subtle)] px-3.5 py-2.5">
                <div className="text-[13px] font-medium text-[var(--text-muted)]">
                  {isJa ? '個人情報' : '个人信息'}
                </div>
                <div
                  data-testid="user-menu-username"
                  className="mt-1 flex items-center space-x-2 font-mono text-sm font-semibold text-[var(--text-primary)]"
                >
                  <User className="h-4 w-4 shrink-0 text-[var(--accent-working-text)]" />
                  <span className="truncate">{username}</span>
                </div>
              </div>

              {/* Item 2: Theme Toggle */}
              <button
                type="button"
                role="menuitem"
                data-testid="topbar-theme-toggle"
                onClick={toggleTheme}
                className="flex min-h-[40px] w-full items-center justify-between px-3.5 py-2 text-[15px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] whitespace-nowrap"
                title={t('themeToggleTitle')}
              >
                <span className="flex items-center space-x-2">
                  {theme === 'light' ? (
                    <Sun className="h-4 w-4 shrink-0 text-[var(--accent-working-text)]" />
                  ) : (
                    <Moon className="h-4 w-4 shrink-0 text-[var(--accent-working-text)]" />
                  )}
                  <span>{isJa ? 'テーマ切替' : '主题切换'}</span>
                </span>
                <span className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[13px] font-semibold text-[var(--text-secondary)]">
                  {theme === 'light' ? t('themeLight') : t('themeDark')}
                </span>
              </button>

              {/* Item 3: Logout */}
              <div className="mt-1 border-t border-[var(--border-subtle)] pt-1">
                <button
                  type="button"
                  role="menuitem"
                  data-testid="topbar-logout-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="flex min-h-[40px] w-full items-center space-x-2 px-3.5 py-2 text-[15px] font-semibold text-[var(--accent-exception-text)] transition-colors hover:bg-[var(--accent-exception-bg)] whitespace-nowrap"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>{t('logout')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
