import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Power,
  CreditCard,
  ShieldAlert,
  UserCog,
  LogOut,
  Terminal,
  ExternalLink,
  Menu,
  X,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Globe,
  Clock,
  ShieldCheck,
  Eye,
  Lock,
  Save,
  ChevronRight
} from 'lucide-react';
import { devApi } from './api';
import SuspensionPage from './SuspensionPage';

const PAYMENT_STATUS_OPTIONS = ['Pending', 'Partially Paid', 'Overdue', 'Paid'];

function formatDateTime(iso) {
  if (!iso) return 'Not recorded yet';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  } catch {
    return iso;
  }
}

export default function DeveloperLayout({ developer, onLogout, onBackToStore }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);

  const [dashboardData, setDashboardData] = useState(null);
  const [settingsForm, setSettingsForm] = useState({
    projectName: 'Sri Manikanta Sai Grocery Website',
    clientName: 'Sri Manikanta Sai General Store',
    websiteUrl: 'https://grocerykcl.vercel.app',
    websiteStatus: 'active',
    isSuspended: false,
    lastStatusChange: '',
    lastChangedBy: '',
    paymentStatus: 'Pending',
    outstandingAmount: '₹15,000',
    paymentNoticeHeading: '',
    paymentNoticeDescription: '',
    paymentInstructions: '',
    developerEmail: 'joelramireddy@gmail.com',
    developerPhone: '+91 95426 70795',
    suspensionHeading: '',
    suspensionMessage: '',
    brandName: 'Sparks Digital'
  });

  const [logs, setLogs] = useState([]);
  const [banner, setBanner] = useState(null);
  const [showSuspendModal, setShowSuspendModal] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [pwSaving, setPwSaving] = useState(false);

  const showToast = useCallback((type, text) => {
    setBanner({ type, text });
    setTimeout(() => {
      setBanner((prev) => (prev && prev.text === text ? null : prev));
    }, 5000);
  }, []);

  const loadDashboard = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        else setRefreshing(true);

        const data = await devApi.getDashboard();
        setDashboardData(data);
        if (data.websiteSettings) {
          setSettingsForm((prev) => ({ ...prev, ...data.websiteSettings }));
        }
        if (Array.isArray(data.recentLogs)) {
          setLogs(data.recentLogs);
        }
      } catch (err) {
        showToast('error', err.message || 'Failed to load developer console data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setIsMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFieldChange = (field, value) => {
    setSettingsForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSaveSettings = async (e) => {
    if (e) e.preventDefault();
    try {
      setSaving(true);
      const res = await devApi.updateWebsiteSettings({
        projectName: settingsForm.projectName,
        clientName: settingsForm.clientName,
        websiteUrl: settingsForm.websiteUrl,
        paymentStatus: settingsForm.paymentStatus,
        outstandingAmount: settingsForm.outstandingAmount,
        paymentNoticeHeading: settingsForm.paymentNoticeHeading,
        paymentNoticeDescription: settingsForm.paymentNoticeDescription,
        paymentInstructions: settingsForm.paymentInstructions,
        developerEmail: settingsForm.developerEmail,
        developerPhone: settingsForm.developerPhone,
        suspensionHeading: settingsForm.suspensionHeading,
        suspensionMessage: settingsForm.suspensionMessage,
        brandName: settingsForm.brandName
      });
      if (res.settings) {
        setSettingsForm((prev) => ({ ...prev, ...res.settings }));
      }
      await loadDashboard(true);
      showToast('success', 'Settings saved persistently to backend database.');
    } catch (err) {
      showToast('error', err.message || 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusSwitchRequest = (targetSuspend) => {
    if (targetSuspend) {
      setShowSuspendModal(true);
    } else {
      executeStatusToggle(false);
    }
  };

  const executeStatusToggle = async (nextSuspended) => {
    try {
      setTogglingStatus(true);
      const res = await devApi.updateWebsiteStatus(nextSuspended);
      if (res.settings) {
        setSettingsForm((prev) => ({ ...prev, ...res.settings }));
      }
      setShowSuspendModal(false);
      await loadDashboard(true);
      showToast(
        'success',
        nextSuspended
          ? 'Public website suspended. Visitors now see the Sparks Digital notice.'
          : 'Public website resumed. Storefront is now live for customers.'
      );
    } catch (err) {
      showToast('error', err.message || 'Failed to change website status.');
    } finally {
      setTogglingStatus(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!pwForm.currentPassword || !pwForm.newPassword) {
      showToast('error', 'Please fill in current and new passwords.');
      return;
    }
    if (pwForm.newPassword.length < 8) {
      showToast('error', 'New developer password must be at least 8 characters long.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast('error', 'New password and confirmation do not match.');
      return;
    }

    try {
      setPwSaving(true);
      await devApi.changePassword(pwForm.currentPassword, pwForm.newPassword);
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await loadDashboard(true);
      showToast('success', 'Developer console password updated securely.');
    } catch (err) {
      showToast('error', err.message || 'Failed to change password.');
    } finally {
      setPwSaving(false);
    }
  };

  const isSuspended = Boolean(settingsForm.isSuspended || settingsForm.websiteStatus === 'suspended');

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, desc: 'Project health, status & recent activity' },
    { id: 'control', label: 'Website Control', icon: Power, desc: 'Master availability & suspension switch' },
    { id: 'payment', label: 'Payment Settings', icon: CreditCard, desc: 'Invoice status, balance & billing notice' },
    { id: 'suspension', label: 'Suspension Page', icon: ShieldAlert, desc: 'Customize public notice & live preview' },
    { id: 'account', label: 'Account Settings', icon: UserCog, desc: 'Developer profile, role & password' }
  ];

  const activeNav = navItems.find((n) => n.id === activeTab) || navItems[0];

  const paymentBadgeClasses = {
    Pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    'Partially Paid': 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    Overdue: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    Paid: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
  };

  const SidebarContent = () => (
    <>
      {/* Branding */}
      <div className="px-5 py-4 border-b border-slate-800/90 flex items-center space-x-3 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
          <Terminal size={18} className="text-white" />
        </div>
        <div className="min-w-0">
          <h2 className="font-display font-bold text-sm text-white tracking-tight truncate">
            SPARKS DIGITAL
          </h2>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-indigo-400">
            Developer Console
          </p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleTabChange(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center space-x-3 min-w-0">
                <Icon size={16} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {isActive && <ChevronRight size={14} className="shrink-0" />}
            </button>
          );
        })}
      </nav>

      {/* Bottom Status & Actions */}
      <div className="p-4 border-t border-slate-800/90 space-y-2.5 shrink-0">
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800/90 text-xs">
          <div className="flex items-center justify-between mb-1">
            <span className="text-slate-400 font-medium">Site State</span>
            <span
              className={`inline-flex items-center space-x-1.5 font-bold uppercase text-[10px] ${
                isSuspended ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isSuspended ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                }`}
              />
              <span>{isSuspended ? 'Suspended' : 'Active'}</span>
            </span>
          </div>
          <p className="text-[11px] text-slate-500 truncate">{developer?.email}</p>
        </div>

        <button
          onClick={onBackToStore}
          className="w-full h-9 flex items-center justify-center space-x-2 px-3 rounded-xl border border-slate-800 hover:bg-slate-800 text-xs font-semibold text-slate-300 transition-colors"
        >
          <ExternalLink size={14} className="shrink-0" />
          <span>Open Storefront</span>
        </button>

        <button
          onClick={onLogout}
          className="w-full h-9 flex items-center justify-center space-x-2 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-300 transition-colors"
        >
          <LogOut size={14} className="shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Desktop Sticky Sidebar — occupies dedicated 264px column, never overlaps content */}
      <aside className="hidden lg:flex lg:flex-col w-[264px] shrink-0 bg-slate-900 border-r border-slate-800/90 sticky top-0 h-screen z-30">
        <SidebarContent />
      </aside>

      {/* Mobile & Tablet Collapsible Drawer */}
      {isMobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setIsMobileNavOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[85vw] bg-slate-900 border-r border-slate-800 flex flex-col h-full z-10">
            <button
              onClick={() => setIsMobileNavOpen(false)}
              className="absolute top-3.5 right-3 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Application Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-slate-950/95 backdrop-blur-md border-b border-slate-800/90 px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center space-x-3 min-w-0">
              <button
                onClick={() => setIsMobileNavOpen(true)}
                className="lg:hidden h-9 w-9 flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white shrink-0"
                aria-label="Open menu"
              >
                <Menu size={18} />
              </button>
              <div className="min-w-0">
                <h1 className="font-display font-bold text-base sm:text-lg text-white truncate">
                  {activeNav.label}
                </h1>
                <p className="text-xs text-slate-400 truncate">
                  {activeNav.desc}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2.5 shrink-0">
              <span
                className={`hidden sm:inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                  isSuspended
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isSuspended ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                  }`}
                />
                <span>{isSuspended ? 'Website Suspended' : 'Website Active'}</span>
              </span>

              <button
                onClick={() => loadDashboard(true)}
                disabled={refreshing}
                className="h-9 w-9 flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
                title="Refresh Console"
                aria-label="Refresh Console"
              >
                <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>
        </header>

        {/* Status Toast Banner */}
        {banner && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div
              className={`max-w-6xl mx-auto p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm ${
                banner.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                {banner.type === 'success' ? (
                  <CheckCircle2 size={17} className="shrink-0" />
                ) : (
                  <AlertTriangle size={17} className="shrink-0" />
                )}
                <span className="truncate">{banner.text}</span>
              </div>
              <button
                onClick={() => setBanner(null)}
                className="opacity-70 hover:opacity-100 shrink-0"
                aria-label="Dismiss notification"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Main Content Body */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-6xl w-full mx-auto space-y-6">
          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center space-y-3 text-slate-400">
              <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-400 rounded-full animate-spin" />
              <span className="text-sm">Loading Sparks Digital Developer Console...</span>
            </div>
          ) : (
            <>
              {/* ==================== TAB 1: OVERVIEW ==================== */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {/* Three Equal-Height Overview Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
                    {/* Card 1: Client Project */}
                    <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4 min-w-0">
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                          Client Project
                        </span>
                        <h2 className="font-display font-bold text-base text-white leading-snug break-words">
                          {settingsForm.projectName}
                        </h2>
                      </div>
                      <p className="text-xs text-slate-400 pt-2 border-t border-slate-800/80 truncate">
                        Client: <span className="text-slate-200 font-medium">{settingsForm.clientName}</span>
                      </p>
                    </div>

                    {/* Card 2: Public Website Status */}
                    <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4 min-w-0">
                      <div className="space-y-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                          Public Website Status
                        </span>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-bold uppercase border ${
                              isSuspended
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isSuspended ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                              }`}
                            />
                            <span>{isSuspended ? 'Suspended' : 'Active'}</span>
                          </span>
                          <Globe size={18} className="text-slate-500 shrink-0" />
                        </div>
                      </div>
                      <a
                        href={settingsForm.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-indigo-400 hover:text-indigo-300 hover:underline inline-flex items-center space-x-1.5 pt-2 border-t border-slate-800/80 min-w-0"
                      >
                        <span className="truncate">{settingsForm.websiteUrl}</span>
                        <ExternalLink size={12} className="shrink-0" />
                      </a>
                    </div>

                    {/* Card 3: Developer Payment Status */}
                    <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4 min-w-0 md:col-span-2 xl:col-span-1">
                      <div className="space-y-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                          Developer Payment Status
                        </span>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold border ${
                              paymentBadgeClasses[settingsForm.paymentStatus] ||
                              paymentBadgeClasses.Pending
                            }`}
                          >
                            {settingsForm.paymentStatus}
                          </span>
                          <span className="font-display font-bold text-lg text-amber-400">
                            {settingsForm.outstandingAmount}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 flex items-center space-x-1.5 pt-2 border-t border-slate-800/80">
                        <Clock size={12} className="shrink-0 text-slate-500" />
                        <span className="truncate">
                          Last change: {formatDateTime(settingsForm.lastStatusChange)}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Quick Website Availability Controls */}
                  <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 sm:p-6 space-y-4">
                    <div>
                      <h2 className="font-display font-bold text-base text-white">
                        Quick Website Availability Controls
                      </h2>
                      <p className="text-xs text-slate-400 mt-1">
                        Control public storefront availability while keeping Client Admin and Developer Consoles accessible.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {isSuspended ? (
                        <button
                          onClick={() => handleStatusSwitchRequest(false)}
                          disabled={togglingStatus}
                          className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center"
                        >
                          {togglingStatus ? 'Resuming...' : 'Resume Website Immediately'}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleStatusSwitchRequest(true)}
                          disabled={togglingStatus}
                          className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center"
                        >
                          Suspend Public Website
                        </button>
                      )}

                      <button
                        onClick={() => handleTabChange('payment')}
                        className="h-10 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors inline-flex items-center justify-center"
                      >
                        Configure Payment Notice
                      </button>

                      <button
                        onClick={() => handleTabChange('suspension')}
                        className="h-10 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors inline-flex items-center justify-center"
                      >
                        Preview Suspension Page
                      </button>
                    </div>
                  </div>

                  {/* Recent Developer Audit Activity */}
                  <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-800/80">
                      <h3 className="font-display font-bold text-sm text-white">
                        Recent Developer Audit Activity
                      </h3>
                      <span className="text-xs text-slate-400">
                        DB Mode:{' '}
                        <strong className="text-slate-200">
                          {dashboardData?.securitySummary?.postgresConnected
                            ? 'Neon PostgreSQL'
                            : 'Local Persistent Cache'}
                        </strong>
                      </span>
                    </div>

                    {logs.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4">
                        No developer audit events recorded yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
                        {logs.map((log) => (
                          <div
                            key={log.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/20 shrink-0">
                                {log.action}
                              </span>
                              <span className="text-slate-300 break-words">{log.details}</span>
                            </div>
                            <span className="text-[11px] text-slate-500 shrink-0 sm:text-right">
                              {formatDateTime(log.timestamp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ==================== TAB 2: WEBSITE CONTROL ==================== */}
              {activeTab === 'control' && (
                <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 sm:p-6 space-y-6">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 border-b border-slate-800/80 pb-6">
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400 block">
                        Master Availability Switch
                      </span>
                      <h2 className="font-display font-bold text-lg text-white">
                        Public Website Suspension Control
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-400 max-w-xl leading-relaxed">
                        Toggle switch <strong className="text-rose-300">ON</strong> to pause the public storefront and show the Sparks Digital billing notice. Toggle <strong className="text-emerald-300">OFF</strong> to resume immediately.
                      </p>
                    </div>

                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex items-center justify-between md:justify-end space-x-4 shrink-0">
                      <div className="text-left md:text-right">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">
                          Suspension Mode
                        </span>
                        <span
                          className={`text-sm font-bold ${
                            isSuspended ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {isSuspended ? 'ON (Suspended)' : 'OFF (Active)'}
                        </span>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isSuspended}
                        disabled={togglingStatus}
                        onClick={() => handleStatusSwitchRequest(!isSuspended)}
                        className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                          isSuspended ? 'bg-rose-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow transition duration-200 ${
                            isSuspended ? 'translate-x-6' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/90 space-y-2">
                      <h3 className="font-semibold text-white uppercase tracking-wider text-[11px]">
                        When Switch is ON (Suspended)
                      </h3>
                      <ul className="space-y-1.5 text-slate-400 list-disc list-inside">
                        <li>Public homepage &amp; product routes display the Sparks Digital Suspension Page.</li>
                        <li>Unauthenticated public store APIs return HTTP 503 with notice only.</li>
                        <li>Developer Console remains accessible for resuming anytime.</li>
                        <li>Client Admin Console remains accessible to its authorized store admin.</li>
                      </ul>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/90 space-y-2">
                      <h3 className="font-semibold text-white uppercase tracking-wider text-[11px]">
                        Last Recorded Status Change
                      </h3>
                      <p className="text-slate-300">
                        <span className="text-slate-500">Current State:</span>{' '}
                        <strong className={isSuspended ? 'text-rose-400' : 'text-emerald-400'}>
                          {isSuspended ? 'SUSPENDED' : 'ACTIVE'}
                        </strong>
                      </p>
                      <p className="text-slate-300">
                        <span className="text-slate-500">Updated At:</span>{' '}
                        {formatDateTime(settingsForm.lastStatusChange)}
                      </p>
                      <p className="text-slate-300 break-all">
                        <span className="text-slate-500">Authorized Developer:</span>{' '}
                        {settingsForm.lastChangedBy || developer?.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    {isSuspended ? (
                      <button
                        onClick={() => handleStatusSwitchRequest(false)}
                        disabled={togglingStatus}
                        className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                      >
                        {togglingStatus ? 'Resuming...' : 'Resume Public Website Now'}
                      </button>
                    ) : (
                      <button
                        onClick={() => handleStatusSwitchRequest(true)}
                        disabled={togglingStatus}
                        className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
                      >
                        Suspend Public Website
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* ==================== TAB 3: PAYMENT SETTINGS ==================== */}
              {activeTab === 'payment' && (
                <form
                  onSubmit={handleSaveSettings}
                  className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 sm:p-6 space-y-5"
                >
                  <div className="border-b border-slate-800/80 pb-4">
                    <h2 className="font-display font-bold text-base sm:text-lg text-white">
                      Developer Payment &amp; Billing Management
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Configure invoice status, outstanding development balance, payment notice copy, and contact details. Status changes are strictly manual.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Developer Payment Status
                      </label>
                      <select
                        value={settingsForm.paymentStatus}
                        onChange={(e) => handleFieldChange('paymentStatus', e.target.value)}
                        className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      >
                        {PAYMENT_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Outstanding Development Payment
                      </label>
                      <input
                        type="text"
                        value={settingsForm.outstandingAmount}
                        onChange={(e) => handleFieldChange('outstandingAmount', e.target.value)}
                        placeholder="e.g. ₹15,000"
                        className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Developer Contact Email
                      </label>
                      <input
                        type="email"
                        value={settingsForm.developerEmail}
                        onChange={(e) => handleFieldChange('developerEmail', e.target.value)}
                        className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Developer Phone Number
                      </label>
                      <input
                        type="text"
                        value={settingsForm.developerPhone}
                        onChange={(e) => handleFieldChange('developerPhone', e.target.value)}
                        className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Payment Notice Heading
                    </label>
                    <input
                      type="text"
                      value={settingsForm.paymentNoticeHeading}
                      onChange={(e) => handleFieldChange('paymentNoticeHeading', e.target.value)}
                      className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Payment Notice Description
                    </label>
                    <textarea
                      rows={3}
                      value={settingsForm.paymentNoticeDescription}
                      onChange={(e) => handleFieldChange('paymentNoticeDescription', e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Payment Instructions (UPI / Bank Transfer Details)
                    </label>
                    <textarea
                      rows={4}
                      value={settingsForm.paymentInstructions}
                      onChange={(e) => handleFieldChange('paymentInstructions', e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-10 inline-flex items-center space-x-2 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                    >
                      <Save size={15} />
                      <span>{saving ? 'Saving...' : 'Save Payment Configuration'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* ==================== TAB 4: SUSPENSION PAGE ==================== */}
              {activeTab === 'suspension' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleSaveSettings}
                    className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 sm:p-6 space-y-5"
                  >
                    <div className="border-b border-slate-800/80 pb-4">
                      <h2 className="font-display font-bold text-base sm:text-lg text-white">
                        Customize Suspension Page &amp; Branding
                      </h2>
                      <p className="text-xs text-slate-400 mt-1">
                        Edit the public notice shown when Suspension Mode is ON. Changes sync immediately to suspended views.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                          Developer Agency Branding
                        </label>
                        <input
                          type="text"
                          value={settingsForm.brandName}
                          onChange={(e) => handleFieldChange('brandName', e.target.value)}
                          className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                          Displayed Outstanding Amount
                        </label>
                        <input
                          type="text"
                          value={settingsForm.outstandingAmount}
                          onChange={(e) => handleFieldChange('outstandingAmount', e.target.value)}
                          className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Suspension Page Heading
                      </label>
                      <input
                        type="text"
                        value={settingsForm.suspensionHeading}
                        onChange={(e) => handleFieldChange('suspensionHeading', e.target.value)}
                        className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Suspension Message
                      </label>
                      <textarea
                        rows={3}
                        value={settingsForm.suspensionMessage}
                        onChange={(e) => handleFieldChange('suspensionMessage', e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="h-10 inline-flex items-center space-x-2 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                      >
                        <Save size={15} />
                        <span>{saving ? 'Saving...' : 'Save Suspension Notice'}</span>
                      </button>
                    </div>
                  </form>

                  <div className="space-y-3">
                    <div className="flex items-center space-x-2 text-xs font-semibold uppercase tracking-wider text-indigo-400 px-1">
                      <Eye size={14} />
                      <span>Live Public Suspension Page Preview</span>
                    </div>
                    <SuspensionPage notice={settingsForm} isPreview />
                  </div>
                </div>
              )}

              {/* ==================== TAB 5: ACCOUNT SETTINGS ==================== */}
              {activeTab === 'account' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                  {/* Profile & Role Isolation Card */}
                  <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 sm:p-6 space-y-5">
                    <div className="flex items-center space-x-3 border-b border-slate-800/80 pb-4">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
                        <ShieldCheck size={20} className="text-indigo-400" />
                      </div>
                      <div>
                        <h2 className="font-display font-bold text-base text-white">
                          Developer Identity &amp; Role
                        </h2>
                        <p className="text-xs text-slate-400">
                          Isolated from Client Admin authentication
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 text-xs sm:text-sm">
                      <div className="flex justify-between gap-3 py-2 border-b border-slate-800/60">
                        <span className="text-slate-400">Developer Name</span>
                        <span className="font-semibold text-white text-right">{developer?.name}</span>
                      </div>
                      <div className="flex justify-between gap-3 py-2 border-b border-slate-800/60">
                        <span className="text-slate-400">Developer Email</span>
                        <span className="font-semibold text-white text-right break-all">{developer?.email}</span>
                      </div>
                      <div className="flex justify-between gap-3 py-2 border-b border-slate-800/60">
                        <span className="text-slate-400">Authorization Role</span>
                        <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                          {developer?.role || 'DEVELOPER'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3 py-2">
                        <span className="text-slate-400">Last Login</span>
                        <span className="text-slate-300 text-right">{formatDateTime(developer?.lastLoginAt)}</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/90 text-xs text-slate-400 space-y-1">
                      <p className="font-semibold text-slate-200">Strict Role Separation Active</p>
                      <p>
                        Client administrators receive HTTP 403 Forbidden on all developer routes and cannot modify suspension status or billing notices.
                      </p>
                    </div>
                  </div>

                  {/* Change Password Form */}
                  <form
                    onSubmit={handlePasswordSubmit}
                    className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex items-center space-x-3 border-b border-slate-800/80 pb-4">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                        <Lock size={18} className="text-amber-400" />
                      </div>
                      <div>
                        <h2 className="font-display font-bold text-base text-white">
                          Update Developer Password
                        </h2>
                        <p className="text-xs text-slate-400">
                          Replaces your developer bcrypt hash and invalidates prior sessions
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Current Password
                      </label>
                      <input
                        type="password"
                        value={pwForm.currentPassword}
                        onChange={(e) =>
                          setPwForm((p) => ({ ...p, currentPassword: e.target.value }))
                        }
                        required
                        className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        New Password (min 8 chars)
                      </label>
                      <input
                        type="password"
                        value={pwForm.newPassword}
                        onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                        minLength={8}
                        required
                        className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        value={pwForm.confirmPassword}
                        onChange={(e) =>
                          setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))
                        }
                        minLength={8}
                        required
                        className="w-full h-10 bg-slate-950 border border-slate-800 rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={pwSaving}
                      className="w-full h-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                    >
                      {pwSaving ? 'Updating Password...' : 'Update Developer Password'}
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Confirmation Modal Before Suspending Public Website */}
      {showSuspendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start space-x-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <ShieldAlert size={20} className="text-rose-400" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base text-white">
                  Confirm Website Suspension
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Switching suspension mode <strong className="text-rose-300">ON</strong> will immediately block public visitors from accessing the storefront and store APIs.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 text-xs space-y-1.5 text-slate-300">
              <p>
                <span className="text-slate-500">Outstanding Notice:</span>{' '}
                <strong className="text-amber-400">{settingsForm.outstandingAmount}</strong>
              </p>
              <p>
                <span className="text-slate-500">Client Admin Console:</span> Remains accessible
              </p>
              <p>
                <span className="text-slate-500">Developer Console:</span> Remains accessible to resume anytime
              </p>
            </div>

            <div className="flex items-center justify-end space-x-3">
              <button
                type="button"
                onClick={() => setShowSuspendModal(false)}
                disabled={togglingStatus}
                className="h-9 px-4 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-300 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeStatusToggle(true)}
                disabled={togglingStatus}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
              >
                {togglingStatus ? 'Suspending...' : 'Confirm & Suspend Website'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
