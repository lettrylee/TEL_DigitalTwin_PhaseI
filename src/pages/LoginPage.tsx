import React, { useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { mockAuthProvider } from '../data/providers';
import { Lock, User, Eye, EyeOff, Globe, Shield, Sun, Moon } from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess: (username: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { lang, toggleLang, t } = useI18n();
  const { theme, toggleTheme, tokens } = useTheme();
  const isJa = lang === 'ja-JP';

  const [account, setAccount] = useState('demo');
  const [password, setPassword] = useState('TELdemo2026!');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!account.trim() || !password.trim()) {
      setErrorMsg(t('loginErrorEmpty'));
      return;
    }

    setLoading(true);
    try {
      const session = await mockAuthProvider.login(account.trim(), password.trim());
      onLoginSuccess(session.username);
    } catch {
      setErrorMsg(t('loginErrorInvalid'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex h-screen w-screen items-center justify-center bg-[var(--bg-page)] text-[var(--text-secondary)] select-none overflow-hidden transition-colors">
      {/* Subtle Digital Grid Background */}
      <div
        className="absolute inset-0 opacity-15"
        style={{
          backgroundImage: `linear-gradient(to right, ${tokens.ui.working} 1px, transparent 1px), linear-gradient(to bottom, ${tokens.ui.working} 1px, transparent 1px)`,
          backgroundSize: '40px 40px'
        }}
      />

      {/* Theme & Language Switches at Top-Right */}
      <div className="absolute top-6 right-6 z-10 flex items-center space-x-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          data-testid="login-theme-toggle"
          title={t('themeToggleTitle')}
          aria-label={t('themeToggleTitle')}
          className="flex items-center space-x-1.5 whitespace-nowrap rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[15px] font-semibold text-[var(--text-primary)] shadow-sm backdrop-blur hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)] transition-colors"
        >
          {theme === 'light' ? <Sun className="h-4 w-4 text-[var(--accent-working-text)]" /> : <Moon className="h-4 w-4 text-[var(--accent-working-text)]" />}
          <span>{theme === 'light' ? t('themeLight') : t('themeDark')}</span>
        </button>

        <button
          type="button"
          onClick={toggleLang}
          className="flex items-center space-x-1.5 whitespace-nowrap rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[15px] font-semibold text-[var(--text-primary)] shadow-sm backdrop-blur hover:border-[var(--accent-working)] hover:text-[var(--accent-working-text)] transition-colors"
        >
          <Globe className="h-4 w-4" />
          <span>{lang === 'zh-CN' ? '日本語' : '中文'}</span>
        </button>
      </div>

      {/* Login Card */}
      <div
        className="relative z-10 w-full max-w-md rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 backdrop-blur"
        style={{ boxShadow: tokens.ui.floatingShadow }}
      >
        {/* Brand Container with Official TEL Logo */}
        <div className="flex flex-col items-center mb-6">
          <BrandLogo size="lg" className="mb-4" />
          <h2 className="text-xl font-bold tracking-wide text-[var(--text-primary)] text-center">
            {t('loginTitle')}
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-muted)] text-center">
            {t('loginSubtitle')}
          </p>
        </div>

        {/* Demo Credentials Alert */}
        <div className="mb-6 rounded border border-[var(--accent-working-border)] bg-[var(--accent-working-bg)] p-3.5 text-sm text-[var(--text-secondary)]">
          <div className="flex items-center space-x-2 font-bold text-[var(--accent-working-text)] mb-1">
            <Shield className="h-4 w-4" />
            <span>{isJa ? 'ログインアカウント案内' : '登录账号说明'}</span>
          </div>
          <p className="text-[13px] text-[var(--text-secondary)]">{t('loginHint')}</p>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="mb-4 rounded border border-[var(--accent-exception-border)] bg-[var(--accent-exception-bg)] p-3 text-sm font-medium text-[var(--accent-exception-text)]">
            {errorMsg}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[15px] font-medium text-[var(--text-secondary)] mb-1.5">
              {t('account')}
            </label>
            <div className="relative">
              <input
                type="text"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="w-full rounded border border-[var(--border-default)] bg-[var(--bg-input)] pl-10 pr-3 py-2.5 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-working)] focus:outline-none"
              />
              <User className="absolute left-3 top-3 h-4 w-4 text-[var(--text-muted)]" />
            </div>
          </div>

          <div>
            <label className="block text-[15px] font-medium text-[var(--text-secondary)] mb-1.5">
              {t('password')}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded border border-[var(--border-default)] bg-[var(--bg-input)] pl-10 pr-10 py-2.5 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-working)] focus:outline-none"
              />
              <Lock className="absolute left-3 top-3 h-4 w-4 text-[var(--text-muted)]" />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded bg-[var(--accent-working)] py-3 text-base font-bold text-[var(--text-on-accent)] shadow-md transition-opacity hover:opacity-90 active:scale-[0.99]"
          >
            {loading ? (isJa ? '検証中...' : '验证中...') : t('loginAction')}
          </button>
        </form>

        {/* Footer Note */}
        <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 text-center text-xs text-[var(--text-muted)]">
          {t('demoBanner')} · Tokyo Electron Limited
        </div>
      </div>
    </div>
  );
};
