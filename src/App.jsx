import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Products from './pages/Products';
import About from './pages/About';
import Gallery from './pages/Gallery';
import Contact from './pages/Contact';
import Footer from './components/Footer';
import WhatsAppButton from './components/WhatsAppButton';
import MobileBottomBar from './components/MobileBottomBar';
import AdminLayout from './admin/AdminLayout';
import AdminLogin from './admin/AdminLogin';
import { authStorage, adminApi } from './admin/api';
import { StoreProvider, useStore } from './context/StoreContext';
import DeveloperLayout from './developer/DeveloperLayout';
import DeveloperLogin from './developer/DeveloperLogin';
import SuspensionPage from './developer/SuspensionPage';
import { devAuthStorage, devApi, DEV_AUTH_EVENT } from './developer/api';

function StorefrontShell({
  activePage,
  setActivePage,
  selectedCategory,
  setSelectedCategory,
  handleOpenAdmin,
  handleOpenDeveloper
}) {
  const { isSuspended, suspensionNotice, siteStatusChecked } = useStore();

  // Brief check so a suspended website never flashes storefront content
  if (!siteStatusChecked) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  // Respect Developer Suspension Mode across homepage & all direct public product URLs
  if (isSuspended) {
    return (
      <SuspensionPage
        notice={suspensionNotice}
        onOpenDeveloper={handleOpenDeveloper}
      />
    );
  }

  const renderPage = () => {
    switch (activePage) {
      case 'home':
        return (
          <Home
            setActivePage={setActivePage}
            onCategorySelect={setSelectedCategory}
          />
        );
      case 'products':
        return (
          <Products
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
          />
        );
      case 'about':
        return <About />;
      case 'gallery':
        return <Gallery />;
      case 'contact':
        return <Contact />;
      default:
        return (
          <Home
            setActivePage={setActivePage}
            onCategorySelect={setSelectedCategory}
          />
        );
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-cream selection:bg-primary/10 selection:text-primary">
      {/* Global Brand Watermark — fixed behind all content, visible while scrolling */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <img
          src="/images/logo.png"
          alt=""
          style={{
            width: '520px',
            maxWidth: '70vw',
            opacity: 0.06,
            objectFit: 'contain',
            userSelect: 'none',
            WebkitUserDrag: 'none',
          }}
        />
      </div>

      {/* Sticky Navigation Bar */}
      <Navbar activePage={activePage} setActivePage={setActivePage} onOpenAdmin={handleOpenAdmin} />

      {/* Main Content Layout */}
      <main className="flex-grow relative" style={{ zIndex: 1 }}>
        {renderPage()}
      </main>

      {/* Shared Footer with Admin link */}
      <div className="relative" style={{ zIndex: 1 }}>
        <Footer
          setActivePage={setActivePage}
          onOpenAdmin={handleOpenAdmin}
          onOpenDeveloper={handleOpenDeveloper}
        />
      </div>

      {/* Floating Desktop WhatsApp Button */}
      <WhatsAppButton />

      {/* Mobile Sticky Quick Action Bar */}
      <MobileBottomBar />
    </div>
  );
}

export default function App() {
  const initialPath = typeof window !== 'undefined' ? window.location.pathname : '/';
  const [activePage, setActivePage] = useState(
    initialPath.startsWith('/products') ? 'products' : 'home'
  );
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Admin routing state
  const getAdminSubroute = () => {
    const path = window.location.pathname;
    const hash = window.location.hash;
    if (path.startsWith('/admin/dashboard') || hash === '#admin/dashboard') return 'dashboard';
    if (path.startsWith('/admin/login') || hash === '#admin/login') return 'login';
    if (path.startsWith('/admin') || hash === '#admin') return 'dashboard';
    return null;
  };

  // Independent Developer Console routing state (/developer-console/*)
  const getDeveloperSubroute = () => {
    const path = window.location.pathname;
    const hash = window.location.hash;
    if (path.startsWith('/developer-console/dashboard') || hash === '#developer-console/dashboard') return 'dashboard';
    if (path.startsWith('/developer-console/login') || hash === '#developer-console/login') return 'login';
    if (path.startsWith('/developer-console') || hash === '#developer-console') return 'dashboard';
    return null;
  };

  const [adminRoute, setAdminRoute] = useState(getAdminSubroute());
  const [adminUser, setAdminUser] = useState(authStorage.getUser());

  const [devRoute, setDevRoute] = useState(getDeveloperSubroute());
  const [devUser, setDevUser] = useState(devAuthStorage.getUser());

  // Listen to browser forward/back buttons, URL hash changes, and independent auth events
  useEffect(() => {
    const handlePopState = () => {
      setAdminRoute(getAdminSubroute());
      setDevRoute(getDeveloperSubroute());
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);

    const handleAdminAuthChange = () => {
      setAdminUser(authStorage.getUser());
    };
    const handleDevAuthChange = () => {
      setDevUser(devAuthStorage.getUser());
    };

    window.addEventListener('sms_admin_auth_changed', handleAdminAuthChange);
    window.addEventListener(DEV_AUTH_EVENT, handleDevAuthChange);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
      window.removeEventListener('sms_admin_auth_changed', handleAdminAuthChange);
      window.removeEventListener(DEV_AUTH_EVENT, handleDevAuthChange);
    };
  }, []);

  // Verify Client Admin token on mount if in admin route
  useEffect(() => {
    if (adminRoute && authStorage.getToken()) {
      adminApi.verify()
        .then(res => {
          if (res.user) {
            setAdminUser(res.user);
            authStorage.setUser(res.user);
          }
        })
        .catch(() => {
          authStorage.removeToken();
          setAdminUser(null);
        });
    }
  }, [adminRoute]);

  // Verify Developer token independently if in developer console route
  useEffect(() => {
    if (devRoute && devAuthStorage.getToken()) {
      devApi.me()
        .then(res => {
          if (res.developer) {
            setDevUser(res.developer);
            devAuthStorage.setUser(res.developer);
          }
        })
        .catch(() => {
          devAuthStorage.removeToken();
          setDevUser(null);
        });
    }
  }, [devRoute]);

  const handleOpenAdmin = () => {
    if (adminUser && authStorage.getToken()) {
      setAdminRoute('dashboard');
      window.history.pushState({}, '', '/admin/dashboard');
    } else {
      setAdminRoute('login');
      window.history.pushState({}, '', '/admin/login');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDeveloper = () => {
    if (devUser && devAuthStorage.getToken()) {
      setDevRoute('dashboard');
      window.history.pushState({}, '', '/developer-console/dashboard');
    } else {
      setDevRoute('login');
      window.history.pushState({}, '', '/developer-console/login');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToStore = () => {
    setAdminRoute(null);
    setDevRoute(null);
    window.history.pushState({}, '', '/');
    setActivePage('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminLoginSuccess = (user) => {
    setAdminUser(user);
    authStorage.setUser(user);
    setAdminRoute('dashboard');
    window.history.pushState({}, '', '/admin/dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminLogout = () => {
    authStorage.removeToken();
    setAdminUser(null);
    setAdminRoute('login');
    window.history.pushState({}, '', '/admin/login');
  };

  const handleDevLoginSuccess = (developer) => {
    setDevUser(developer);
    devAuthStorage.setUser(developer);
    setDevRoute('dashboard');
    window.history.pushState({}, '', '/developer-console/dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDevLogout = async () => {
    await devApi.logout();
    setDevUser(null);
    setDevRoute('login');
    window.history.pushState({}, '', '/developer-console/login');
  };

  // 1. SPARKS DIGITAL DEVELOPER CONSOLE (Strictly independent; always accessible even if public site is suspended)
  if (devRoute) {
    const isDevAuthenticated = Boolean(devUser && devAuthStorage.getToken());

    if (isDevAuthenticated && devRoute === 'login') {
      window.history.replaceState({}, '', '/developer-console/dashboard');
      return (
        <DeveloperLayout
          developer={devUser}
          onLogout={handleDevLogout}
          onBackToStore={handleBackToStore}
        />
      );
    }

    if (!isDevAuthenticated) {
      if (devRoute === 'dashboard') {
        window.history.replaceState({}, '', '/developer-console/login');
      }
      return (
        <DeveloperLogin
          onLoginSuccess={handleDevLoginSuccess}
          onBackToStore={handleBackToStore}
        />
      );
    }

    return (
      <DeveloperLayout
        developer={devUser}
        onLogout={handleDevLogout}
        onBackToStore={handleBackToStore}
      />
    );
  }

  // 2. CLIENT ADMIN CONSOLE (Unchanged; always accessible to store admin even if public site is suspended)
  if (adminRoute) {
    const isAuthenticated = Boolean(adminUser && authStorage.getToken());

    if (isAuthenticated && adminRoute === 'login') {
      window.history.replaceState({}, '', '/admin/dashboard');
      return (
        <AdminLayout
          user={adminUser}
          onLogout={handleAdminLogout}
          onBackToStore={handleBackToStore}
        />
      );
    }

    if (!isAuthenticated) {
      if (adminRoute === 'dashboard') {
        window.history.replaceState({}, '', '/admin/login');
      }
      return (
        <AdminLogin
          onLoginSuccess={handleAdminLoginSuccess}
          onBackToStore={handleBackToStore}
        />
      );
    }

    return (
      <AdminLayout
        user={adminUser}
        onLogout={handleAdminLogout}
        onBackToStore={handleBackToStore}
      />
    );
  }

  // 3. PUBLIC CUSTOMER STOREFRONT (Protected by Suspension Gate via StoreProvider)
  return (
    <StoreProvider>
      <StorefrontShell
        activePage={activePage}
        setActivePage={setActivePage}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        handleOpenAdmin={handleOpenAdmin}
        handleOpenDeveloper={handleOpenDeveloper}
      />
    </StoreProvider>
  );
}
