import React from 'react';
import { Lock, Shield } from 'lucide-react';

export default function SuspensionPage({ isPreview = false, onOpenDeveloper }) {
  const handleDeveloperClick = () => {
    if (isPreview) return;
    if (onOpenDeveloper) {
      onOpenDeveloper();
    } else {
      window.location.href = '/developer-console';
    }
  };

  return (
    <div
      className={`${
        isPreview ? 'rounded-2xl border border-slate-800 py-14 px-6' : 'min-h-screen px-4 py-12'
      } bg-slate-950 text-slate-100 flex flex-col items-center justify-center text-center`}
    >
      <div className="w-full max-w-md mx-auto flex flex-col items-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center">
          <Lock size={20} className="text-indigo-400" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-white tracking-tight">
            Website Temporarily Suspended
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            This website is currently suspended. Please check back later.
          </p>
        </div>

        <div className="pt-6 flex flex-col items-center space-y-2.5">
          <p className="text-xs text-slate-500">Powered by Sparks Digital</p>

          <button
            type="button"
            onClick={handleDeveloperClick}
            className="inline-flex items-center space-x-1.5 text-xs text-slate-400 hover:text-indigo-400 transition-colors py-1 px-2 rounded-md hover:bg-slate-900/80"
          >
            <Shield size={12} className="shrink-0" />
            <span>Developer Console Login</span>
          </button>
        </div>
      </div>
    </div>
  );
}
