import React from 'react';
import {
  ShieldAlert,
  CreditCard,
  Mail,
  Phone,
  AlertTriangle,
  FileText,
  Sparkles,
  Clock
} from 'lucide-react';

export default function SuspensionPage({ notice = {}, isPreview = false }) {
  const {
    brandName = 'Sparks Digital',
    projectName = 'Sri Manikanta Sai Grocery Website',
    clientName = 'Sri Manikanta Sai General Store',
    suspensionHeading = 'Website Temporarily Suspended',
    suspensionMessage = 'This storefront is currently offline pending project billing settlement.',
    paymentNoticeHeading = 'Service Temporarily Suspended — Pending Development Payment',
    paymentNoticeDescription = 'Public access to this website has been temporarily paused due to an unsettled website development and deployment balance.',
    outstandingAmount = '₹15,000',
    paymentInstructions = 'Please clear the outstanding settlement via UPI or Bank Transfer and send the transaction receipt to Sparks Digital.',
    developerEmail = 'joelramireddy@gmail.com',
    developerPhone = '+91 95426 70795',
    lastStatusChange = null
  } = notice || {};

  const formattedDate = lastStatusChange
    ? new Date(lastStatusChange).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : null;

  return (
    <div
      className={`${
        isPreview ? 'rounded-2xl border border-slate-800 p-4 sm:p-6' : 'min-h-screen px-4 py-10 sm:py-16'
      } bg-slate-950 text-slate-100 flex flex-col items-center justify-center relative overflow-hidden`}
    >
      {/* Subtle ambient background */}
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[540px] h-[540px] bg-rose-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[380px] h-[380px] bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-2xl relative z-10 space-y-6">
        {/* Top Developer Agency Brand Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-2">
          <div className="inline-flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <Sparkles size={18} className="text-white" />
            </div>
            <div>
              <span className="font-display font-bold text-sm tracking-wide text-white block leading-tight">
                {brandName}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-widest text-indigo-400 block">
                Web Operations & Billing Notice
              </span>
            </div>
          </div>

          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
            <span>Status: Suspended</span>
          </span>
        </div>

        {/* Main Card */}
        <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-rose-950/80 via-slate-900 to-slate-900 border-b border-slate-800 px-6 sm:px-8 py-7">
            <div className="flex items-start space-x-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <ShieldAlert size={24} className="text-rose-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-widest text-rose-400 mb-1">
                  {projectName}
                </p>
                <h1 className="font-display font-extrabold text-xl sm:text-2xl text-white leading-snug">
                  {suspensionHeading}
                </h1>
                {suspensionMessage && (
                  <p className="text-slate-300 text-sm mt-2 leading-relaxed">
                    {suspensionMessage}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Payment Notice & Outstanding Balance */}
          <div className="p-6 sm:p-8 space-y-6">
            <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800/80 pb-4">
                <div className="flex items-start space-x-3">
                  <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-display font-bold text-sm sm:text-base text-white">
                      {paymentNoticeHeading}
                    </h2>
                    {paymentNoticeDescription && (
                      <p className="text-xs sm:text-sm text-slate-400 mt-1 leading-relaxed">
                        {paymentNoticeDescription}
                      </p>
                    )}
                  </div>
                </div>

                {outstandingAmount && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl px-4 py-3 text-left sm:text-right shrink-0">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300 block">
                      Outstanding Amount
                    </span>
                    <span className="font-display font-extrabold text-xl sm:text-2xl text-amber-400">
                      {outstandingAmount}
                    </span>
                  </div>
                )}
              </div>

              {/* Payment Instructions */}
              {paymentInstructions && (
                <div className="space-y-2">
                  <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-indigo-300">
                    <CreditCard size={14} />
                    <span>Payment & Reactivation Instructions</span>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                    {paymentInstructions}
                  </div>
                </div>
              )}
            </div>

            {/* Developer Contact Details */}
            <div className="space-y-3">
              <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                <FileText size={14} />
                <span>Contact {brandName} Developer Support</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {developerEmail && (
                  <a
                    href={`mailto:${developerEmail}`}
                    className="flex items-center space-x-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500/50 transition group"
                  >
                    <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                      <Mail size={16} className="text-indigo-400" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">
                        Developer Email
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-slate-200 group-hover:text-indigo-300 truncate block">
                        {developerEmail}
                      </span>
                    </div>
                  </a>
                )}

                {developerPhone && (
                  <a
                    href={`tel:${developerPhone.replace(/\s+/g, '')}`}
                    className="flex items-center space-x-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-indigo-500/50 transition group"
                  >
                    <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                      <Phone size={16} className="text-emerald-400" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">
                        Developer Phone
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-slate-200 group-hover:text-emerald-300 truncate block">
                        {developerPhone}
                      </span>
                    </div>
                  </a>
                )}
              </div>
            </div>

            {/* Footer Meta */}
            <div className="pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Client Account: <strong className="text-slate-300">{clientName}</strong>
              </span>
              {formattedDate && (
                <span className="inline-flex items-center space-x-1">
                  <Clock size={12} />
                  <span>Updated: {formattedDate}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-slate-500">
          Managed by <span className="text-indigo-400 font-semibold">{brandName}</span> &bull; Website access resumes immediately after billing settlement confirmation.
        </p>
      </div>
    </div>
  );
}
