import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import multer from 'multer';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';

// Load environment variables from .env
dotenv.config();

import { db } from './db.js';
import { generateToken, verifyToken, authenticateToken, verifyAdminLogin } from './auth.js';
import { realtime } from './realtime.js';
import { uploadToCloudinary, deleteFromCloudinary } from './cloudinary.js';
import devRoutes from './devRoutes.js';
import { ensureDeveloperAccount, verifyDeveloperToken, extractBearerToken } from './devAuth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Securely initialize or synchronize admin from environment variables safely
function ensureInitialAdmin() {
  try {
    const admins = db.getAdmins();
    const envEmail = (process.env.ADMIN_EMAIL || 'joelramireddy@gmail.com').trim().toLowerCase();
    const envPassword = process.env.ADMIN_PASSWORD || process.env.ADMIN_INITIAL_PASSWORD;
    const defaultOwnerHash = '$2b$10$7/g2U5J1jIRkUxkwpFDguuGgaTl1UvCXqgVdHFYbjqVdydFZWQ/TG'; // srimanikantasai

    let joelAdmin = admins.find(a => a.email.toLowerCase() === 'joelramireddy@gmail.com');
    if (!joelAdmin) {
      admins.push({
        id: 'admin-joel',
        email: 'joelramireddy@gmail.com',
        name: 'Joel Rami Reddy',
        role: 'owner',
        passwordHash: defaultOwnerHash,
        createdAt: new Date().toISOString()
      });
      db.saveAdmins(admins);
      console.log(`[AUTH] Owner account initialized for joelramireddy@gmail.com.`);
    }

    if (envPassword) {
      let targetAdmin = admins.find(a => a.email.toLowerCase() === envEmail) || admins[0];
      if (targetAdmin) {
        targetAdmin.email = envEmail;
        const matches = bcrypt.compareSync(envPassword, targetAdmin.passwordHash);
        if (!matches) {
          const salt = bcrypt.genSaltSync(10);
          targetAdmin.passwordHash = bcrypt.hashSync(envPassword, salt);
          targetAdmin.updatedAt = new Date().toISOString();
          db.saveAdmins(admins);
          console.log(`[AUTH] Administrator credentials synchronized securely.`);
        }
      }
    }
    console.log(`[AUTH] Administrator accounts verified (${admins.length} account(s)).`);
  } catch (err) {
    console.error('[AUTH ERROR] Error initializing administrator account:', err);
  }
}

ensureInitialAdmin();
ensureDeveloperAccount();
db.whenReady().then(() => {
  ensureInitialAdmin();
  return ensureDeveloperAccount();
});

// Prevent broadcasting store data events over public SSE while website is suspended
realtime.setEventFilter((eventType) => {
  if (eventType === 'website:status') return true;
  return !db.getDeveloperSettings()?.isSuspended;
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const PORT = process.env.PORT || 5000;

// Production CORS Configuration
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000',
  'https://grocerykcl.vercel.app'
];

if (process.env.FRONTEND_URL) {
  process.env.FRONTEND_URL.split(',').forEach(u => {
    const trimmed = u.trim().replace(/\/+$/, '');
    if (trimmed && !allowedOrigins.includes(trimmed)) allowedOrigins.push(trimmed);
  });
}
if (process.env.CLIENT_URL) {
  process.env.CLIENT_URL.split(',').forEach(u => {
    const trimmed = u.trim().replace(/\/+$/, '');
    if (trimmed && !allowedOrigins.includes(trimmed)) allowedOrigins.push(trimmed);
  });
}

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  if (allowedOrigins.includes(normalized)) return true;

  try {
    const { hostname } = new URL(origin);
    // Only allow project-scoped Vercel preview deployments or configured local dev hosts
    if (hostname === 'grocerykcl.vercel.app' || (hostname.startsWith('grocerykcl-') && hostname.endsWith('.vercel.app'))) {
      return true;
    }
    if (process.env.NODE_ENV !== 'production' && (hostname === 'localhost' || hostname === '127.0.0.1')) return true;
  } catch (_) {}

  return false;
};

// Ensure Neon PostgreSQL cache sync completes before serving requests on cold start
app.use(async (req, res, next) => {
  await db.whenReady();
  next();
});

// URL normalization middleware to prevent 404s from duplicated slashes or prefix mismatches
app.use((req, res, next) => {
  if (req.url.includes('//')) {
    req.url = req.url.replace(/\/+/g, '/');
  }
  if (req.url.startsWith('/api/api/')) {
    req.url = req.url.replace(/^\/api\/api\//, '/api/');
  }
  if (req.url.startsWith('/auth/') || req.url.startsWith('/admin/login') || req.url.startsWith('/admin/verify')) {
    req.url = `/api${req.url}`;
  }
  next();
});

// Middleware
app.use(cors({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-access-token', 'x-auth-token', 'x-dev-token']
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static uploads folder
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// ==========================================
// REAL-TIME SERVER-SENT EVENTS (SSE)
// ==========================================

// GET /api/realtime/events - Real-time SSE connection for customer storefronts & admin
app.get('/api/realtime/events', (req, res) => {
  realtime.handleConnection(req, res);
});

// GET /api/realtime/status - Health of real-time connection pool
app.get('/api/realtime/status', (req, res) => {
  res.json({
    status: 'ok',
    connectedClients: realtime.getClientCount(),
    timestamp: new Date().toISOString()
  });
});

// ==========================================
// SPARKS DIGITAL DEVELOPER CONSOLE & SITE STATUS
// ==========================================

// Public website availability status (never exposes credentials or protected store items)
const handlePublicSiteStatus = (req, res) => {
  const devSettings = db.getDeveloperSettings();
  const isSuspended = Boolean(devSettings?.isSuspended);
  return res.json({
    status: isSuspended ? 'suspended' : 'active',
    suspended: isSuspended,
    notice: isSuspended ? db.getPublicSuspensionPayload() : null
  });
};

app.get('/api/site-status', handlePublicSiteStatus);
app.get('/api/public/site-status', handlePublicSiteStatus);

// Mount strictly isolated Developer Console routes
app.use('/api/developer', devRoutes);

// Middleware protecting public storefront APIs when website is suspended
// Client Admin Console and Developer Console remain operational via verified tokens.
function enforceWebsiteActiveForPublic(req, res, next) {
  const devSettings = db.getDeveloperSettings();
  if (!devSettings?.isSuspended) {
    return next();
  }
  const token = extractBearerToken(req);
  if (token && (verifyToken(token) || verifyDeveloperToken(token))) {
    return next();
  }
  return res.status(503).json({
    suspended: true,
    status: 'suspended',
    error: 'This website is temporarily suspended.',
    suspensionNotice: db.getPublicSuspensionPayload()
  });
}

// Multer in-memory storage (for Cloudinary stream upload with local fallback)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|webp|svg|gif|avif/;
    const ext = path.extname(file.originalname).toLowerCase().slice(1);
    const mime = file.mimetype;
    if (allowed.test(ext) || allowed.test(mime)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, WEBP, GIF, and SVG image files are allowed.'));
    }
  }
});

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================

// Handle admin login (supports both /api/auth/login and /api/admin/login)
const handleAdminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const admin = await verifyAdminLogin(email, password);
    if (!admin) {
      return res.status(401).json({ error: 'Invalid email address or password.' });
    }

    const token = generateToken(admin);
    db.addLog('ADMIN_LOGIN', `Admin ${admin.email} logged in successfully`, admin.email);

    return res.json({
      success: true,
      token,
      admin
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Internal server error during authentication.' });
  }
};

app.post('/api/auth/login', handleAdminLogin);
app.post('/api/admin/login', handleAdminLogin);
app.post('/auth/login', handleAdminLogin);
app.post('/admin/login', handleAdminLogin);

// Handle session verification (supports both /api/auth/verify and /api/admin/verify)
const handleAdminVerify = (req, res) => {
  return res.json({
    valid: true,
    user: req.user
  });
};

app.get('/api/auth/verify', authenticateToken, handleAdminVerify);
app.get('/api/admin/verify', authenticateToken, handleAdminVerify);
app.get('/auth/verify', authenticateToken, handleAdminVerify);
app.get('/admin/verify', authenticateToken, handleAdminVerify);

// POST /api/auth/change-password
app.post('/api/auth/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    const admins = db.getAdmins();
    const adminIndex = admins.findIndex(a => a.id === req.user.id);
    if (adminIndex === -1) {
      return res.status(404).json({ error: 'Admin user not found.' });
    }

    const valid = await bcrypt.compare(currentPassword, admins[adminIndex].passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const salt = bcrypt.genSaltSync(10);
    admins[adminIndex].passwordHash = bcrypt.hashSync(newPassword, salt);
    admins[adminIndex].updatedAt = new Date().toISOString();
    db.saveAdmins(admins);

    db.addLog('PASSWORD_CHANGED', `Admin ${req.user.email} updated account password`, req.user.email);
    return res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({ error: 'Failed to update password.' });
  }
});

// ==========================================
// DASHBOARD STATS
// ==========================================

// GET /api/stats
app.get('/api/stats', authenticateToken, (req, res) => {
  try {
    const products = db.getProducts();
    const categories = db.getCategories();
    const orders = db.getOrders();

    const totalProducts = products.length;
    const inStockCount = products.filter(p => p.inStock && (p.stock === undefined || p.stock > 0)).length;
    const outOfStockCount = products.filter(p => !p.inStock || p.stock === 0).length;
    const lowStockCount = products.filter(p => p.stock !== undefined && p.stock > 0 && p.stock <= (p.lowStockThreshold || 5)).length;
    const unverifiedPriceCount = products.filter(p => p.priceNote === 'provisional').length;
    const missingImageCount = products.filter(p => !p.image || p.image === '/images/grocery.jpg').length;

    const pendingOrders = orders.filter(o => o.orderStatus === 'Pending').length;
    const inProgressOrders = orders.filter(o => ['Confirmed', 'Preparing', 'Ready for Delivery', 'Out for Delivery'].includes(o.orderStatus)).length;
    const completedOrders = orders.filter(o => o.orderStatus === 'Completed').length;
    const cancelledOrders = orders.filter(o => o.orderStatus === 'Cancelled').length;

    // Real confirmed revenue
    const totalRevenue = orders
      .filter(o => o.orderStatus === 'Completed' || o.paymentStatus === 'Paid Online')
      .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    return res.json({
      totalProducts,
      inStockCount,
      outOfStockCount,
      lowStockCount,
      unverifiedPriceCount,
      missingImageCount,
      totalCategories: categories.length,
      pendingOrders,
      inProgressOrders,
      completedOrders,
      cancelledOrders,
      totalOrders: orders.length,
      totalRevenue
    });
  } catch (err) {
    console.error('Stats error:', err);
    return res.status(500).json({ error: 'Failed to calculate dashboard statistics.' });
  }
});

// ==========================================
// PRODUCT MANAGEMENT (91 ITEMS)
// ==========================================

// GET /api/products
app.get('/api/products', enforceWebsiteActiveForPublic, (req, res) => {
  try {
    let products = db.getProducts();
    const { category, search, stockStatus, priceStatus, sort } = req.query;

    if (category && category !== 'all') {
      products = products.filter(p => p.categoryId === category);
    }

    if (search) {
      const q = search.toLowerCase();
      products = products.filter(p =>
        p.name.toLowerCase().includes(q) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        (p.subcategory && p.subcategory.toLowerCase().includes(q)) ||
        p.packSize.toLowerCase().includes(q)
      );
    }

    if (stockStatus) {
      if (stockStatus === 'instock') {
        products = products.filter(p => p.inStock && (p.stock === undefined || p.stock > 0));
      } else if (stockStatus === 'outofstock') {
        products = products.filter(p => !p.inStock || p.stock === 0);
      } else if (stockStatus === 'lowstock') {
        products = products.filter(p => p.stock !== undefined && p.stock > 0 && p.stock <= (p.lowStockThreshold || 5));
      }
    }

    if (priceStatus) {
      if (priceStatus === 'verified') {
        products = products.filter(p => p.priceNote === 'verified');
      } else if (priceStatus === 'provisional') {
        products = products.filter(p => p.priceNote === 'provisional');
      }
    }

    if (sort) {
      if (sort === 'name-asc') products.sort((a, b) => a.name.localeCompare(b.name));
      if (sort === 'name-desc') products.sort((a, b) => b.name.localeCompare(a.name));
      if (sort === 'price-asc') products.sort((a, b) => (a.price || 0) - (b.price || 0));
      if (sort === 'price-desc') products.sort((a, b) => (b.price || 0) - (a.price || 0));
      if (sort === 'stock-asc') products.sort((a, b) => (a.stock || 0) - (b.stock || 0));
      if (sort === 'stock-desc') products.sort((a, b) => (b.stock || 0) - (a.stock || 0));
    }

    return res.json(products);
  } catch (err) {
    console.error('Get products error:', err);
    return res.status(500).json({ error: 'Failed to fetch products.' });
  }
});

// GET /api/products/:id
app.get('/api/products/:id', enforceWebsiteActiveForPublic, (req, res) => {
  const products = db.getProducts();
  const product = products.find(p => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  return res.json(product);
});

// POST /api/products
app.post('/api/products', authenticateToken, (req, res) => {
  try {
    const { name, categoryId, subcategory, brand, packSize, price, priceNote, variants, inStock, stock, lowStockThreshold, image, description } = req.body;

    if (!name || !categoryId || price === undefined) {
      return res.status(400).json({ error: 'Product name, category, and price are required.' });
    }

    const products = db.getProducts();
    const id = req.body.id || `prod-${Date.now()}`;

    // Check duplicate ID
    if (products.some(p => p.id === id)) {
      return res.status(400).json({ error: 'Product with this ID already exists.' });
    }

    const newProduct = {
      id,
      name: name.trim(),
      categoryId,
      subcategory: subcategory || '',
      brand: brand || 'General',
      packSize: packSize || 'Per Pack',
      price: Number(price),
      priceNote: priceNote || 'verified',
      variants: Array.isArray(variants) ? variants : [],
      inStock: inStock !== undefined ? Boolean(inStock) : true,
      stock: stock !== undefined ? Number(stock) : 25,
      lowStockThreshold: lowStockThreshold !== undefined ? Number(lowStockThreshold) : 5,
      image: image || '/images/grocery.jpg',
      description: description || '',
      isActive: true,
      createdAt: new Date().toISOString()
    };

    products.push(newProduct);
    db.saveProducts(products);
    db.addLog('PRODUCT_CREATED', `Added new product: ${newProduct.name} (₹${newProduct.price})`, req.user.email);
    realtime.broadcast('product:created', newProduct);

    return res.status(201).json(newProduct);
  } catch (err) {
    console.error('Create product error:', err);
    return res.status(500).json({ error: 'Failed to create product.' });
  }
});

// PUT /api/products/:id
app.put('/api/products/:id', authenticateToken, (req, res) => {
  try {
    const products = db.getProducts();
    const index = products.findIndex(p => p.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const oldProduct = products[index];
    if (req.body.publicId && oldProduct.publicId && oldProduct.publicId !== req.body.publicId) {
      deleteFromCloudinary(oldProduct.publicId).catch(() => {});
    }

    const updated = {
      ...oldProduct,
      ...req.body,
      id: oldProduct.id, // prevent id tampering
      updatedAt: new Date().toISOString()
    };

    if (req.body.price !== undefined) updated.price = Number(req.body.price);
    if (req.body.stock !== undefined) {
      updated.stock = Number(req.body.stock);
      updated.inStock = updated.stock > 0;
    }

    products[index] = updated;
    db.saveProducts(products);

    // If price changed, log specifically
    if (oldProduct.price !== updated.price) {
      db.addLog('PRICE_UPDATED', `Price changed for "${updated.name}" from ₹${oldProduct.price} to ₹${updated.price}`, req.user.email);
    } else {
      db.addLog('PRODUCT_UPDATED', `Updated product details: "${updated.name}"`, req.user.email);
    }

    realtime.broadcast('product:updated', updated);
    return res.json(updated);
  } catch (err) {
    console.error('Update product error:', err);
    return res.status(500).json({ error: 'Failed to update product.' });
  }
});

// DELETE /api/products/:id
app.delete('/api/products/:id', authenticateToken, (req, res) => {
  try {
    const products = db.getProducts();
    const index = products.findIndex(p => p.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const deleted = products.splice(index, 1)[0];
    db.saveProducts(products);
    db.deleteProductFromDb(deleted.id);
    if (deleted.publicId) {
      deleteFromCloudinary(deleted.publicId).catch(() => {});
    }
    db.addLog('PRODUCT_DELETED', `Removed product: "${deleted.name}" (ID: ${deleted.id})`, req.user.email);
    realtime.broadcast('product:deleted', { id: deleted.id });

    return res.json({ success: true, message: `Product "${deleted.name}" deleted successfully.` });
  } catch (err) {
    console.error('Delete product error:', err);
    return res.status(500).json({ error: 'Failed to delete product.' });
  }
});

// POST /api/products/bulk
app.post('/api/products/bulk', authenticateToken, (req, res) => {
  try {
    const { action, productIds, payload } = req.body;
    if (!action || !Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ error: 'Action and productIds array are required.' });
    }

    const products = db.getProducts();
    let updatedCount = 0;

    products.forEach(p => {
      if (productIds.includes(p.id)) {
        if (action === 'setInStock') {
          p.inStock = Boolean(payload.inStock);
          if (p.inStock && p.stock === 0) p.stock = 10;
          updatedCount++;
        } else if (action === 'setCategory') {
          p.categoryId = payload.categoryId;
          updatedCount++;
        } else if (action === 'setPriceVerified') {
          p.priceNote = 'verified';
          updatedCount++;
        } else if (action === 'setStock') {
          p.stock = Number(payload.stock);
          p.inStock = p.stock > 0;
          updatedCount++;
        }
      }
    });

    db.saveProducts(products);
    db.addLog('BULK_PRODUCT_UPDATE', `Bulk updated ${updatedCount} products with action: ${action}`, req.user.email);
    realtime.broadcast('products:bulk', { action, productIds, payload });

    return res.json({ success: true, updatedCount });
  } catch (err) {
    console.error('Bulk update error:', err);
    return res.status(500).json({ error: 'Failed to perform bulk update.' });
  }
});

// ==========================================
// INVENTORY & STOCK MANAGEMENT
// ==========================================

// POST /api/inventory/adjust
app.post('/api/inventory/adjust', authenticateToken, (req, res) => {
  try {
    const { productId, change, reason, unit } = req.body;
    if (!productId || change === undefined) {
      return res.status(400).json({ error: 'Product ID and change amount are required.' });
    }

    const products = db.getProducts();
    const product = products.find(p => p.id === productId);
    if (!product) return res.status(404).json({ error: 'Product not found.' });

    const prevStock = Number(product.stock) || 0;
    const newStock = Math.max(0, prevStock + Number(change));

    product.stock = newStock;
    product.inStock = newStock > 0;
    db.saveProducts(products);

    const logEntry = db.addInventoryLog({
      productId,
      productName: product.name,
      adjustment: Number(change) >= 0 ? `+${change}` : `${change}`,
      previousStock: prevStock,
      newStock,
      reason: reason || 'Manual adjustment from admin panel',
      unit: unit || product.packSize,
      admin: req.user.email
    });

    db.addLog('STOCK_ADJUSTED', `Adjusted stock for "${product.name}": ${prevStock} -> ${newStock} (${reason || 'Adjustment'})`, req.user.email);
    realtime.broadcast('inventory:adjusted', { productId: product.id, stock: product.stock, inStock: product.inStock });

    return res.json({ success: true, product, log: logEntry });
  } catch (err) {
    console.error('Stock adjustment error:', err);
    return res.status(500).json({ error: 'Failed to adjust stock.' });
  }
});

// GET /api/inventory/logs
app.get('/api/inventory/logs', authenticateToken, (req, res) => {
  const logs = db.getInventoryLogs();
  return res.json(logs);
});

// ==========================================
// CATEGORY MANAGEMENT
// ==========================================

// GET /api/categories
app.get('/api/categories', enforceWebsiteActiveForPublic, (req, res) => {
  try {
    const categories = db.getCategories();
    const products = db.getProducts();

    // Attach product count to each category
    const withCounts = categories.map(cat => ({
      ...cat,
      productCount: products.filter(p => p.categoryId === cat.id).length
    }));

    return res.json(withCounts);
  } catch (err) {
    console.error('Get categories error:', err);
    return res.status(500).json({ error: 'Failed to fetch categories.' });
  }
});

// POST /api/categories
app.post('/api/categories', authenticateToken, (req, res) => {
  try {
    const { id, name, description, image, icon } = req.body;
    if (!name) return res.status(400).json({ error: 'Category name is required.' });

    const categories = db.getCategories();
    const catId = id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    if (categories.some(c => c.id === catId)) {
      return res.status(400).json({ error: 'Category with this ID already exists.' });
    }

    const newCategory = {
      id: catId,
      name: name.trim(),
      description: description || '',
      image: image || '/images/grocery.jpg',
      icon: icon || 'ShoppingBag',
      enabled: true
    };

    categories.push(newCategory);
    db.saveCategories(categories);
    db.addLog('CATEGORY_CREATED', `Added category: "${newCategory.name}"`, req.user.email);
    realtime.broadcast('category:created', newCategory);

    return res.status(201).json(newCategory);
  } catch (err) {
    console.error('Create category error:', err);
    return res.status(500).json({ error: 'Failed to create category.' });
  }
});

// PUT /api/categories/:id
app.put('/api/categories/:id', authenticateToken, (req, res) => {
  try {
    const categories = db.getCategories();
    const index = categories.findIndex(c => c.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Category not found.' });

    const updated = {
      ...categories[index],
      ...req.body,
      id: categories[index].id
    };

    categories[index] = updated;
    db.saveCategories(categories);
    db.addLog('CATEGORY_UPDATED', `Updated category: "${updated.name}"`, req.user.email);
    realtime.broadcast('category:updated', updated);

    return res.json(updated);
  } catch (err) {
    console.error('Update category error:', err);
    return res.status(500).json({ error: 'Failed to update category.' });
  }
});

// DELETE /api/categories/:id
app.delete('/api/categories/:id', authenticateToken, (req, res) => {
  try {
    const categories = db.getCategories();
    const index = categories.findIndex(c => c.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Category not found.' });

    // Check if any products reference this category
    const products = db.getProducts();
    const attachedCount = products.filter(p => p.categoryId === req.params.id).length;
    if (attachedCount > 0) {
      return res.status(400).json({
        error: `Cannot delete category because ${attachedCount} products are assigned to it. Reassign or remove them first.`
      });
    }

    const deleted = categories.splice(index, 1)[0];
    db.saveCategories(categories);
    db.deleteCategoryFromDb(deleted.id);
    if (deleted.publicId) {
      deleteFromCloudinary(deleted.publicId).catch(() => {});
    }
    db.addLog('CATEGORY_DELETED', `Deleted category: "${deleted.name}"`, req.user.email);
    realtime.broadcast('category:deleted', { id: deleted.id });

    return res.json({ success: true, message: `Category "${deleted.name}" deleted successfully.` });
  } catch (err) {
    console.error('Delete category error:', err);
    return res.status(500).json({ error: 'Failed to delete category.' });
  }
});

// ==========================================
// ORDER MANAGEMENT
// ==========================================

// GET /api/orders
app.get('/api/orders', authenticateToken, (req, res) => {
  try {
    let orders = db.getOrders();
    const { status, search } = req.query;

    if (status && status !== 'all') {
      orders = orders.filter(o => o.orderStatus === status);
    }

    if (search) {
      const q = search.toLowerCase();
      orders = orders.filter(o =>
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q)
      );
    }

    return res.json(orders);
  } catch (err) {
    console.error('Get orders error:', err);
    return res.status(500).json({ error: 'Failed to fetch orders.' });
  }
});

// GET /api/orders/:id
app.get('/api/orders/:id', authenticateToken, (req, res) => {
  const orders = db.getOrders();
  const order = orders.find(o => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  return res.json(order);
});

// POST /api/orders (Customer checkout or manual order)
app.post('/api/orders', enforceWebsiteActiveForPublic, (req, res) => {
  try {
    const { customerName, customerPhone, deliveryAddress, items, paymentMethod, notes } = req.body;
    if (!customerName || !customerPhone || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Customer name, phone number, and items are required.' });
    }

    const subtotal = items.reduce((sum, item) => sum + (Number(item.price || 0) * Number(item.quantity || 1)), 0);
    const settings = db.getSettings();
    const deliveryCharge = subtotal >= (settings.freeDeliveryThreshold || 500) ? 0 : (settings.deliveryCharge || 20);
    const total = subtotal + deliveryCharge;

    const newOrder = {
      id: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
      orderDate: new Date().toISOString(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      deliveryAddress: deliveryAddress || 'Store Pickup',
      items,
      subtotal,
      deliveryCharge,
      total,
      paymentMethod: paymentMethod || 'Cash on Delivery',
      paymentStatus: paymentMethod === 'UPI / QR Code' ? 'Pending Verification' : 'Pending',
      orderStatus: 'Pending',
      notes: notes || ''
    };

    const orders = db.getOrders();
    orders.unshift(newOrder);
    db.saveOrders(orders);

    // Update or add customer record
    const customers = db.getCustomers();
    const existingCust = customers.find(c => c.phone === customerPhone.trim());
    if (existingCust) {
      existingCust.totalOrders = (existingCust.totalOrders || 1) + 1;
      existingCust.lastOrderDate = newOrder.orderDate;
    } else {
      customers.push({
        id: `cust-${Date.now()}`,
        name: customerName.trim(),
        phone: customerPhone.trim(),
        address: deliveryAddress || '',
        totalOrders: 1,
        lastOrderDate: newOrder.orderDate,
        status: 'Active'
      });
    }
    db.saveCustomers(customers);

    db.addLog('ORDER_PLACED', `New order received ${newOrder.id} from ${customerName} (₹${total})`, 'system');

    return res.status(201).json(newOrder);
  } catch (err) {
    console.error('Create order error:', err);
    return res.status(500).json({ error: 'Failed to create order.' });
  }
});

// PUT /api/orders/:id/status
app.put('/api/orders/:id/status', authenticateToken, (req, res) => {
  try {
    const { status, paymentStatus, cancelReason } = req.body;
    const orders = db.getOrders();
    const order = orders.find(o => o.id === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    const prevStatus = order.orderStatus;
    if (status) order.orderStatus = status;
    if (paymentStatus) order.paymentStatus = paymentStatus;
    if (cancelReason) order.cancelReason = cancelReason;
    order.updatedAt = new Date().toISOString();

    db.saveOrders(orders);
    db.addLog('ORDER_STATUS_UPDATED', `Order ${order.id} status changed: ${prevStatus} -> ${order.orderStatus}`, req.user.email);

    return res.json(order);
  } catch (err) {
    console.error('Update order status error:', err);
    return res.status(500).json({ error: 'Failed to update order status.' });
  }
});

// ==========================================
// CUSTOMER MANAGEMENT
// ==========================================

// GET /api/customers
app.get('/api/customers', authenticateToken, (req, res) => {
  try {
    let customers = db.getCustomers();
    const { search } = req.query;
    if (search) {
      const q = search.toLowerCase();
      customers = customers.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.address && c.address.toLowerCase().includes(q))
      );
    }
    return res.json(customers);
  } catch (err) {
    console.error('Get customers error:', err);
    return res.status(500).json({ error: 'Failed to fetch customers.' });
  }
});

// ==========================================
// OFFERS & COUPONS
// ==========================================

// GET /api/coupons
app.get('/api/coupons', enforceWebsiteActiveForPublic, (req, res) => {
  const coupons = db.getCoupons();
  return res.json(coupons);
});

// POST /api/coupons
app.post('/api/coupons', authenticateToken, (req, res) => {
  try {
    const { code, discountType, discountValue, minOrderValue, expiryDate, isActive } = req.body;
    if (!code || !discountValue) {
      return res.status(400).json({ error: 'Coupon code and discount value are required.' });
    }

    const coupons = db.getCoupons();
    const cleanCode = code.trim().toUpperCase();

    if (coupons.some(c => c.code === cleanCode)) {
      return res.status(400).json({ error: 'Coupon code already exists.' });
    }

    const newCoupon = {
      id: `coup-${Date.now()}`,
      code: cleanCode,
      discountType: discountType || 'flat',
      discountValue: Number(discountValue),
      minOrderValue: Number(minOrderValue) || 0,
      expiryDate: expiryDate || '2027-12-31',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      createdAt: new Date().toISOString()
    };

    coupons.push(newCoupon);
    db.saveCoupons(coupons);
    db.addLog('COUPON_CREATED', `Created coupon: "${newCoupon.code}" (${newCoupon.discountValue})`, req.user.email);
    realtime.broadcast('coupon:created', newCoupon);

    return res.status(201).json(newCoupon);
  } catch (err) {
    console.error('Create coupon error:', err);
    return res.status(500).json({ error: 'Failed to create coupon.' });
  }
});

// DELETE /api/coupons/:id
app.delete('/api/coupons/:id', authenticateToken, (req, res) => {
  try {
    const coupons = db.getCoupons();
    const index = coupons.findIndex(c => c.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Coupon not found.' });

    const deleted = coupons.splice(index, 1)[0];
    db.saveCoupons(coupons);
    db.addLog('COUPON_DELETED', `Deleted coupon: "${deleted.code}"`, req.user.email);
    realtime.broadcast('coupon:deleted', { id: deleted.id });

    return res.json({ success: true, message: `Coupon "${deleted.code}" deleted.` });
  } catch (err) {
    console.error('Delete coupon error:', err);
    return res.status(500).json({ error: 'Failed to delete coupon.' });
  }
});

// ==========================================
// STORE SETTINGS
// ==========================================

// GET /api/settings
app.get('/api/settings', enforceWebsiteActiveForPublic, (req, res) => {
  const settings = db.getSettings();
  return res.json(settings);
});

// PUT /api/settings
app.put('/api/settings', authenticateToken, (req, res) => {
  try {
    const settings = db.getSettings();
    const safeBody = { ...req.body };
    delete safeBody.websiteStatus;
    delete safeBody.isSuspended;
    delete safeBody.paymentStatus;
    delete safeBody.outstandingAmount;
    delete safeBody.role;
    const updated = {
      ...settings,
      ...safeBody,
      updatedAt: new Date().toISOString()
    };

    db.saveSettings(updated);
    db.addLog('SETTINGS_UPDATED', `Updated store configuration and contact details`, req.user.email);
    realtime.broadcast('settings:updated', updated);

    return res.json(updated);
  } catch (err) {
    console.error('Update settings error:', err);
    return res.status(500).json({ error: 'Failed to update store settings.' });
  }
});

// ==========================================
// ADMIN ACTIVITY LOGS
// ==========================================

// GET /api/logs
app.get('/api/logs', authenticateToken, (req, res) => {
  const logs = db.getLogs();
  return res.json(logs);
});

// ==========================================
// IMAGE UPLOAD
// ==========================================

// POST /api/upload
app.post('/api/upload', authenticateToken, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided.' });
    }

    // Attempt Cloudinary upload first if credentials are configured
    if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
      try {
        const folder = req.body?.folder ? `grocery-mart/${req.body.folder}` : 'grocery-mart/products';
        const result = await uploadToCloudinary(req.file.buffer, { folder });
        db.addLog('IMAGE_UPLOADED', `Uploaded Cloudinary image: ${result.public_id}`, req.user?.email || 'admin');

        return res.json({
          success: true,
          imageUrl: result.secure_url,
          url: result.secure_url,
          publicId: result.public_id,
          public_id: result.public_id,
          format: result.format,
          bytes: result.bytes
        });
      } catch (cloudErr) {
        console.error('Cloudinary upload failure, using local fallback:', cloudErr.message);
      }
    }

    // Local Disk Fallback
    const ext = path.extname(req.file.originalname).toLowerCase() || '.jpg';
    const cleanBase = path.basename(req.file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${cleanBase}_${Date.now()}${ext}`;
    const localPath = path.join(uploadsDir, filename);
    fs.writeFileSync(localPath, req.file.buffer);

    const imageUrl = `/uploads/${filename}`;
    db.addLog('IMAGE_UPLOADED', `Uploaded local image: ${filename}`, req.user?.email || 'admin');

    return res.json({
      success: true,
      imageUrl,
      url: imageUrl,
      filename
    });
  } catch (err) {
    console.error('Upload error:', err);
    return res.status(500).json({ error: 'Failed to upload image.' });
  }
});

// DELETE /api/upload
app.delete('/api/upload', authenticateToken, async (req, res) => {
  const targetId = req.body?.publicId || req.body?.public_id || req.query?.publicId || req.query?.public_id;
  if (!targetId || typeof targetId !== 'string') {
    return res.status(400).json({ error: 'Valid publicId is required for deletion.' });
  }

  try {
    const result = await deleteFromCloudinary(targetId);
    return res.json({ success: true, result });
  } catch (err) {
    console.error('Cloudinary delete error:', err.message);
    return res.status(500).json({ error: 'Failed to delete asset from Cloudinary.' });
  }
});

// Health check with Neon PostgreSQL and Cloudinary dependency validation
app.get('/api/health', async (req, res) => {
  const neonTest = await db.testConnection();
  const isCloudinaryConfigured = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );

  const isDbHealthy = neonTest.ok || db.isPostgresConnected();

  res.json({
    status: isDbHealthy ? 'healthy' : 'degraded',
    store: 'Sri Manikanta Sai General Store API',
    database: isDbHealthy ? 'connected' : 'offline_cache',
    databaseType: 'Neon PostgreSQL',
    storage: isCloudinaryConfigured ? 'configured' : 'local_fallback',
    storageProvider: isCloudinaryConfigured ? 'Cloudinary' : 'Local Disk',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Start Express Server
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`  Sri Manikanta Sai General Store — Backend API`);
    console.log(`  Listening on: http://localhost:${PORT}`);
    console.log(`  Status: Running and Ready for Admin Operations`);
    console.log(`====================================================`);
  });
}

export default app;
