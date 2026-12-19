import React, { useState } from 'react';
import { ArrowRight, Check, Lock, Mail, ShieldCheck, Building2, UserCheck } from 'lucide-react';
import { DEMO_USERS } from '../data/mockData';
import { UserAccount } from '../types';
import { LogoMark } from './LogoMark';
import { Pill } from './ui';

interface LoginPageProps {
  /** Returns an error message to show, or nothing when the login worked. */
  onLogin: (user: UserAccount, credentials: { email: string; password: string }) => Promise<string | void>;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [selectedUserId, setSelectedUserId] = useState<string>(DEMO_USERS[0].id);
  const [email, setEmail] = useState<string>(DEMO_USERS[0].email);
  const [password, setPassword] = useState<string>('Atlas@2026!');
  const [error, setError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleSelectRole = (user: UserAccount) => {
    setSelectedUserId(user.id);
    setEmail(user.email);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Veuillez saisir votre adresse e-mail professionnelle et votre mot de passe.');
      return;
    }
    const matched =
      DEMO_USERS.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()) ||
      DEMO_USERS.find((u) => u.id === selectedUserId) ||
      DEMO_USERS[0];
    setSubmitting(true);
    const loginError = await onLogin(matched, { email: email.trim(), password });
    setSubmitting(false);
    if (loginError) setError(loginError);
  };

  const activeDemo = DEMO_USERS.find((u) => u.id === selectedUserId) || DEMO_USERS[0];

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[#F6F7F9] dark:bg-[#0B1320]">
      {/* Left Brand & Value Proposition Column */}
      <div className="lg:col-span-6 bg-[#132238] text-white p-8 lg:p-10 xl:p-14 flex flex-col justify-between relative overflow-hidden">
        {/* Subtle geometric blue/brown architectural accents */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full opacity-20"
          style={{ background: 'radial-gradient(circle, #3B82F6 0%, transparent 70%)' }}
        />
        <div
          className="pointer-events-none absolute -bottom-28 -left-20 w-96 h-96 rounded-full opacity-20"
          style={{ background: 'radial-gradient(circle, #9A6336 0%, transparent 70%)' }}
        />

        <div className="relative z-10 space-y-8 xl:space-y-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <LogoMark variant="light" size="lg" />
            <span className="ork-pill bg-white/10 text-[#E0A978] ring-1 ring-inset ring-white/15">
              Orchestrateur d'Opérations IA · PME & Distributeurs Marocains
            </span>
          </div>

          <div className="space-y-4 max-w-xl">
            <h1 className="font-display text-3xl xl:text-4xl font-semibold tracking-[-0.02em] leading-tight text-balance text-white">
              Connecter vos outils. Coordonner vos achats. Garder la décision humaine.
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
              OrkestrIA relie vos fichiers Excel, devis PDF et logiciels de gestion pour analyser les stocks,
              comparer les fournisseurs et préparer vos bons de commande sans jamais remplacer le jugement du gérant.
            </p>
          </div>

          {/* 3-step Human Advantage flow */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 max-w-xl">
            <div className="rounded-xl bg-[#1A2D4A] border border-white/10 p-4 space-y-1.5">
              <div className="text-xs font-mono text-[#93C5FD]">01. Connecter</div>
              <div className="font-display text-sm font-semibold text-white">Excel, CSV & Devis</div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Centralisation immédiate sans changer votre ERP.
              </p>
            </div>
            <div className="rounded-xl bg-[#1A2D4A] border border-white/10 p-4 space-y-1.5">
              <div className="text-xs font-mono text-[#E0A978]">02. Orchestrer</div>
              <div className="font-display text-sm font-semibold text-white">Workflows visibles</div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Calcul des besoins, transit et arbitrage prix/délai.
              </p>
            </div>
            <div className="rounded-xl bg-[#1A2D4A] border border-white/10 p-4 space-y-1.5">
              <div className="text-xs font-mono text-[#93C5FD]">03. Valider</div>
              <div className="font-display text-sm font-semibold text-white">Human Advantage</div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Le responsable modifie, approuve et trace chaque action.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom enterprise trust strip */}
        <div className="relative z-10 pt-8 mt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#E0A978] shrink-0" />
            <span>Espace démo : Atlas Distribution SARL · Casablanca</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#93C5FD] shrink-0" />
            <span>Contrôle d'accès par rôle actif</span>
          </div>
        </div>
      </div>

      {/* Right Authentication & Role Governance Form */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="ork-card w-full max-w-md p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[#132238] dark:text-white">
              Connexion à la plateforme
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Authentifiez-vous pour accéder au tableau de bord et au centre de validation.
            </p>
          </div>

          {/* Role Quick Selector (matches Synthèse PDF Section 1) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5C3A21] dark:text-[#E0A978]">
                Profil de démonstration (Gouvernance & Rôles)
              </span>
              <Pill tone="neutral">1 clic pour pré-remplir</Pill>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_USERS.map((user) => {
                const active = user.id === selectedUserId;
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => handleSelectRole(user)}
                    className={`px-3 py-2.5 rounded-lg text-left border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#132238] text-white border-[#132238] dark:bg-[#1E40AF] dark:border-[#1E40AF]'
                        : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:border-[#8B5A2B] dark:bg-[#19263C] dark:text-slate-200 dark:border-slate-700 dark:hover:border-[#D49A6A]'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{user.role.split(' ')[0]}</div>
                    <div
                      className={`text-[11px] truncate ${
                        active ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {user.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Role Permissions Preview */}
          <div className="rounded-xl bg-[#FAF6F2] dark:bg-[#192436] border border-[#E6DACD] dark:border-slate-700 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5C3A21] dark:text-[#E0A978] flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Périmètre : {activeDemo.role}</span>
              </span>
              <span className="ork-meta font-mono">{activeDemo.company}</span>
            </div>
            <ul className="grid grid-cols-1 gap-1.5 pt-1">
              {activeDemo.permissions.slice(0, 3).map((perm) => (
                <li
                  key={perm}
                  className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2"
                >
                  <Check className="w-3.5 h-3.5 text-[#1E40AF] dark:text-[#60A5FA] shrink-0" />
                  <span>{perm}</span>
                </li>
              ))}
            </ul>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block ork-label text-slate-700 dark:text-slate-300"
              >
                E-mail professionnel
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="ork-input w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#152033] text-sm"
                  placeholder="nom@entreprise.ma"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block ork-label text-slate-700 dark:text-slate-300"
              >
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="ork-input w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#152033] text-sm"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-[#B91C1C] dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="disabled:opacity-60 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{submitting ? 'Connexion…' : "Accéder à l'espace de travail"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
