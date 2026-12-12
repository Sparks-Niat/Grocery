// Centralized Real-Time Store Context for Sri Manikanta Sai General Store
import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { products as initialProducts } from '../data/products';
import { categories as initialCategories } from '../data/categories';
import { storeInfo as initialStoreInfo } from '../data/store';
import { realtimeService } from '../services/realtime';
import { fetchPublicSiteStatus } from '../developer/api';

const StoreContext = createContext(null);

const FEATURED_IDS = [
  "snk-bingo",
  "choc-dairy-milk",
  "bisc-goodday",
  "tea-3roses",
  "dal-kandi",
  "bev-thumsup",
  "soap-santoor",
  "clean-rin-surf"
];

const DEFAULT_PROD_API = 'https://grocery-k0jb.onrender.com';

function getApiUrl(path) {
  const cleanPath = path.startsWith('/') ? path : '/' + path;
  const customUrl = (import.meta.env.VITE_API_URL || '').trim();
  if (customUrl) {
    const cleanCustom = customUrl.replace(/\/+$/, '');
    if (cleanCustom.endsWith('/api') && cleanPath.startsWith('/api/')) {
      return cleanCustom + cleanPath.slice(4);
    }
    return cleanCustom + cleanPath;
  }
  if (
    typeof window !== 'undefined' &&
    window.location.hostname &&
    !window.location.hostname.includes('localhost') &&
    !window.location.hostname.includes('127.0.0.1')
  ) {
    const cleanDefault = DEFAULT_PROD_API.replace(/\/+$/, '');
    return cleanDefault + cleanPath;
  }
  return cleanPath;
}

export function StoreProvider({ children }) {
  const [products, setProducts] = useState(initialProducts);
  const [categories, setCategories] = useState(initialCategories);
  const [storeInfo, setStoreInfo] = useState(initialStoreInfo);
  const [coupons, setCoupons] = useState([]);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);

  // Sparks Digital Developer Console Suspension Gate State
  const [isSuspended, setIsSuspended] = useState(false);
  const [suspensionNotice, setSuspensionNotice] = useState(null);
  const [siteStatusChecked, setSiteStatusChecked] = useState(false);

  const applySuspensionState = useCallback((suspended, notice) => {
    setIsSuspended(Boolean(suspended));
    setSuspensionNotice(suspended ? notice || {} : null);
    setSiteStatusChecked(true);
    if (suspended) {
      // Do not keep protected store data exposed in context state while suspended
      setProducts([]);
      setCategories([]);
      setCoupons([]);
    }
  }, []);

  // Initial load from backend database to ensure single source of truth
  const fetchLatestData = useCallback(async () => {
    try {
      // Always check public site availability before loading store content
      const statusData = await fetchPublicSiteStatus(8000);
      if (statusData && statusData.suspended) {
        applySuspensionState(true, statusData.notice);
        return;
      }

      if (statusData && statusData.suspended === false) {
        setIsSuspended(false);
        setSuspensionNotice(null);
      }
      setSiteStatusChecked(true);

      const [prodRes, catRes, setRes, coupRes] = await Promise.allSettled([
        fetch(getApiUrl('/api/products')),
        fetch(getApiUrl('/api/categories')),
        fetch(getApiUrl('/api/settings')),
        fetch(getApiUrl('/api/coupons'))
      ]);

      // Respect HTTP 503 suspension enforcement from backend APIs
      if (prodRes.status === 'fulfilled' && prodRes.value.status === 503) {
        const suspPayload = await prodRes.value.json().catch(() => null);
        if (suspPayload && suspPayload.suspended) {
          applySuspensionState(true, suspPayload.suspensionNotice);
          return;
        }
      }

      if (prodRes.status === 'fulfilled' && prodRes.value.ok) {
        const prodData = await prodRes.value.json().catch(() => null);
        if (Array.isArray(prodData) && prodData.length > 0) {
          setProducts(prodData);
        }
      }

      if (catRes.status === 'fulfilled' && catRes.value.ok) {
        const catData = await catRes.value.json().catch(() => null);
        if (Array.isArray(catData) && catData.length > 0) {
          setCategories(catData);
        }
      }

      if (setRes.status === 'fulfilled' && setRes.value.ok) {
        const setData = await setRes.value.json().catch(() => null);
        if (setData && typeof setData === 'object' && setData.name) {
          setStoreInfo(prev => ({ ...prev, ...setData }));
        }
      }

      if (coupRes.status === 'fulfilled' && coupRes.value.ok) {
        const coupData = await coupRes.value.json().catch(() => null);
        if (Array.isArray(coupData)) {
          setCoupons(coupData);
        }
      }
    } catch (err) {
      setSiteStatusChecked(true);
      console.warn('Initial background sync note:', err.message);
    }
  }, [applySuspensionState]);

  // Connect to SSE stream and subscribe to targeted delta events
  useEffect(() => {
    fetchLatestData();

    // 0. Real-time Website Availability / Suspension Events from Developer Console
    const unsubSiteStatus = realtimeService.subscribe('website:status', ({ suspended, notice }) => {
      if (suspended) {
        applySuspensionState(true, notice);
      } else {
        applySuspensionState(false, null);
        fetchLatestData();
      }
    });

    // 1. Connection status tracking
    const unsubConn = realtimeService.subscribe('connection:change', ({ connected }) => {
      setIsRealtimeConnected(connected);
      if (connected) {
        fetchLatestData();
      }
    });

    // 2. Real-time Product Created
    const unsubProdCreate = realtimeService.subscribe('product:created', (newProduct) => {
      setProducts(prev => {
        if (prev.some(p => p.id === newProduct.id)) return prev;
        return [newProduct, ...prev];
      });
    });

    // 3. Real-time Product Updated
    const unsubProdUpdate = realtimeService.subscribe('product:updated', (updatedProduct) => {
      setProducts(prev => prev.map(p => (p.id === updatedProduct.id ? { ...p, ...updatedProduct } : p)));
    });

    // 4. Real-time Product Deleted
    const unsubProdDelete = realtimeService.subscribe('product:deleted', ({ id }) => {
      setProducts(prev => prev.filter(p => p.id !== id));
    });

    // 5. Real-time Bulk Product Updates
    const unsubProdBulk = realtimeService.subscribe('products:bulk', ({ action, productIds, payload }) => {
      if (!Array.isArray(productIds)) return;
      setProducts(prev => prev.map(p => {
        if (!productIds.includes(p.id)) return p;
        if (action === 'setInStock') return { ...p, inStock: Boolean(payload.inStock) };
        if (action === 'setCategory') return { ...p, categoryId: payload.categoryId };
        if (action === 'setPriceVerified') return { ...p, priceNote: 'verified' };
        if (action === 'setStock') return { ...p, stock: Number(payload.stock), inStock: Number(payload.stock) > 0 };
        return p;
      }));
    });

    // 6. Real-time Inventory & Stock Adjustment
    const unsubInventory = realtimeService.subscribe('inventory:adjusted', ({ productId, stock, inStock }) => {
      setProducts(prev => prev.map(p => (p.id === productId ? { ...p, stock, inStock } : p)));
    });

    // 7. Real-time Category Created
    const unsubCatCreate = realtimeService.subscribe('category:created', (newCategory) => {
      setCategories(prev => {
        if (prev.some(c => c.id === newCategory.id)) return prev;
        return [...prev, newCategory];
      });
    });

    // 8. Real-time Category Updated
    const unsubCatUpdate = realtimeService.subscribe('category:updated', (updatedCategory) => {
      setCategories(prev => prev.map(c => (c.id === updatedCategory.id ? { ...c, ...updatedCategory } : c)));
    });

    // 9. Real-time Category Deleted
    const unsubCatDelete = realtimeService.subscribe('category:deleted', ({ id }) => {
      setCategories(prev => prev.filter(c => c.id !== id));
    });

    // 10. Real-time Store Settings Updated
    const unsubSettings = realtimeService.subscribe('settings:updated', (updatedSettings) => {
      setStoreInfo(prev => ({ ...prev, ...updatedSettings }));
    });

    // 11. Real-time Coupon Created
    const unsubCouponCreate = realtimeService.subscribe('coupon:created', (newCoupon) => {
      setCoupons(prev => {
        if (prev.some(c => c.id === newCoupon.id || c.code === newCoupon.code)) return prev;
        return [newCoupon, ...prev];
      });
    });

    // 12. Real-time Coupon Deleted
    const unsubCouponDelete = realtimeService.subscribe('coupon:deleted', ({ id }) => {
      setCoupons(prev => prev.filter(c => c.id !== id));
    });

    return () => {
      unsubSiteStatus();
      unsubConn();
      unsubProdCreate();
      unsubProdUpdate();
      unsubProdDelete();
      unsubProdBulk();
      unsubInventory();
      unsubCatCreate();
      unsubCatUpdate();
      unsubCatDelete();
      unsubSettings();
      unsubCouponCreate();
      unsubCouponDelete();
      realtimeService.disconnect();
    };
  }, [fetchLatestData, applySuspensionState]);

  const featuredProducts = useMemo(() => {
    if (isSuspended) return [];
    return products.filter(p => FEATURED_IDS.includes(p.id));
  }, [products, isSuspended]);

  const value = useMemo(() => ({
    products,
    categories,
    storeInfo,
    coupons,
    featuredProducts,
    isRealtimeConnected,
    isSuspended,
    suspensionNotice,
    siteStatusChecked,
    refreshData: fetchLatestData
  }), [
    products,
    categories,
    storeInfo,
    coupons,
    featuredProducts,
    isRealtimeConnected,
    isSuspended,
    suspensionNotice,
    siteStatusChecked,
    fetchLatestData
  ]);

  return (
    <StoreContext.Provider value={value}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) {
    return {
      products: initialProducts,
      categories: initialCategories,
      storeInfo: initialStoreInfo,
      coupons: [],
      featuredProducts: initialProducts.filter(p => FEATURED_IDS.includes(p.id)),
      isRealtimeConnected: false,
      isSuspended: false,
      suspensionNotice: null,
      siteStatusChecked: true,
      refreshData: () => {}
    };
  }
  return context;
}
