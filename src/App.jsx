import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { SocketProvider } from './context/SocketContext';
import DashboardLayout from './components/DashboardLayout';
import OfflineBanner from './components/OfflineBanner';

const RELOAD_STORAGE_KEY = 'zudo_chunk_reload_at';

const triggerChunkReload = () => {
  try {
    const lastReload = Number(sessionStorage.getItem(RELOAD_STORAGE_KEY) || 0);
    if (Date.now() - lastReload > 10000) {
      sessionStorage.setItem(RELOAD_STORAGE_KEY, String(Date.now()));
      window.location.reload();
      return true;
    }
  } catch {
    // Ignore storage errors
  }
  return false;
};

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    if (triggerChunkReload()) {
      event.preventDefault();
    }
  });
}

const lazyWithRetry = (importer) =>
  lazy(async () => {
    try {
      const mod = await importer();
      if (!mod || !mod.default) {
        throw new Error('Chunk module resolved without default export');
      }
      return mod;
    } catch (err) {
      if (triggerChunkReload()) {
        return new Promise(() => {});
      }
      throw err;
    }
  });

class ChunkErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    const msg = String(error?.message || '');
    if (
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('Chunk module resolved without default export') ||
      msg.includes("reading 'default'")
    ) {
      triggerChunkReload();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', height: '70vh', width: '100%', justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '24px' }}>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: 'var(--text-main)' }}>New App Update Available</h2>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-dim)', maxWidth: '420px' }}>
            A newer version of the Admin Panel was deployed. Reload the page to fetch the latest assets.
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              try { sessionStorage.removeItem(RELOAD_STORAGE_KEY); } catch {}
              window.location.reload();
            }}
          >
            Reload Admin Panel
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const Login = lazyWithRetry(() => import('./pages/Login'));
const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const Products = lazyWithRetry(() => import('./pages/Products'));
const Categories = lazyWithRetry(() => import('./pages/Categories'));
const Drivers = lazyWithRetry(() => import('./pages/Drivers'));
const Attendance = lazyWithRetry(() => import('./pages/Attendance'));
const Admins = lazyWithRetry(() => import('./pages/Admins'));
const B2BVerification = lazyWithRetry(() => import('./pages/B2BVerification'));
const B2BDeliveryAddressRequests = lazyWithRetry(() => import('./pages/B2BDeliveryAddressRequests'));
const Users = lazyWithRetry(() => import('./pages/Users'));
const Orders = lazyWithRetry(() => import('./pages/Orders'));
const DeliveryCharges = lazyWithRetry(() => import('./pages/DeliveryCharges'));
const Pickups = lazyWithRetry(() => import('./pages/Pickups'));
const Reviews = lazyWithRetry(() => import('./pages/Reviews'));
const Deliveries = lazyWithRetry(() => import('./pages/Deliveries'));
const Sellers = lazyWithRetry(() => import('./pages/Sellers'));
const Payments = lazyWithRetry(() => import('./pages/Payments'));
const SubCategories = lazyWithRetry(() => import('./pages/SubCategories'));
const AddProduct = lazyWithRetry(() => import('./pages/AddProduct'));
const EditProduct = lazyWithRetry(() => import('./pages/EditProduct'));
const Cash = lazyWithRetry(() => import('./pages/Cash'));
const Locations = lazyWithRetry(() => import('./pages/Locations'));
const Notifications = lazyWithRetry(() => import('./pages/Notifications'));
const PopupAds = lazyWithRetry(() => import('./pages/PopupAds'));
const Banners = lazyWithRetry(() => import('./pages/Banners'));
const Profile = lazyWithRetry(() => import('./pages/Profile'));
const Sales = lazyWithRetry(() => import('./pages/Sales'));
const Commissions = lazyWithRetry(() => import('./pages/Commissions'));
const Coupons = lazyWithRetry(() => import('./pages/Coupons'));
const DistrictDeliveryInfo = lazyWithRetry(() => import('./pages/DistrictDeliveryInfo'));
const Reports = lazyWithRetry(() => import('./pages/Reports'));
const Invoices = lazyWithRetry(() => import('./pages/Invoices'));
const Settings = lazyWithRetry(() => import('./pages/Settings'));

const ProtectedRoute = ({ children }) => {
  const token = localStorage.getItem('zudo_admin_token');
  return token ? children : <Navigate to="/login" />;
};

const PageLoader = () => (
  <div style={{ display: 'flex', height: '100vh', width: '100%', justifyContent: 'center', alignItems: 'center', background: 'var(--bg-color)' }}>
    <div style={{ width: '40px', height: '40px', border: '4px solid var(--glass-border)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
    <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
  </div>
);

import { Toaster } from 'react-hot-toast';

function App() {
  return (
    <ThemeProvider>
      <SocketProvider>
        <Toaster position="top-right" toastOptions={{ duration: 3000, style: { background: 'var(--card-bg)', color: 'var(--text-main)', border: '1px solid var(--glass-border)', borderRadius: '16px' } }} />
        <OfflineBanner />
        <Router>
          <ChunkErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Routes>
              <Route path="/login" element={<Login />} />
              <Route
                path="/*"
                element={
                  <ProtectedRoute>
                    <DashboardLayout>
                      <Suspense fallback={<PageLoader />}>
                        <Routes>
                          <Route path="/" element={<Dashboard />} />
                          <Route path="/orders" element={<Orders />} />
                          <Route path="/delivery-charges" element={<DeliveryCharges />} />
                          <Route path="/district-delivery-info" element={<DistrictDeliveryInfo />} />
                          <Route path="/pickups" element={<Pickups />} />
                          <Route path="/invoices" element={<Invoices />} />
                          <Route path="/reports" element={<Reports />} />
                          <Route path="/products" element={<Products />} />
                          <Route path="/categories" element={<Categories />} />
                          <Route path="/subcategories" element={<SubCategories />} />
                          <Route path="/commissions" element={<Commissions />} />
                          <Route path="/coupons" element={<Coupons />} />
                          <Route path="/sales" element={<Sales />} />
                          <Route path="/drivers" element={<Drivers />} />
                          <Route path="/attendance" element={<Attendance />} />
                          <Route path="/sellers" element={<Sellers />} />
                          <Route path="/sellers/history" element={<Sellers />} />
                          <Route path="/sellers/:sellerId/history" element={<Sellers />} />
                          <Route path="/history" element={<Sellers />} />
                          <Route path="/popup-ads" element={<PopupAds />} />
                          <Route path="/banners" element={<Banners />} />
                          <Route path="/users" element={<Users />} />
                          <Route path="/admins" element={<Admins />} />
                          <Route path="/b2b-verification" element={<B2BVerification />} />
                          <Route path="/b2b-delivery-address-requests" element={<B2BDeliveryAddressRequests />} />
                          {/* Hidden for now; Payments.jsx and backend data preserved for future use */}
                          <Route path="/payments" element={<Navigate to="/" replace />} />
                          <Route path="/cash" element={<Cash />} />
                          <Route path="/locations" element={<Locations />} />
                          <Route path="/reviews" element={<Reviews />} />
                          <Route path="/notifications" element={<Notifications />} />
                          <Route path="/settings" element={<Settings />} />
                          <Route path="/profile" element={<Profile />} />
                          <Route path="/add-product" element={<AddProduct />} />
                          <Route path="/edit-product/:id" element={<EditProduct />} />
                          <Route path="/deliveries" element={<Deliveries />} />
                          <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                      </Suspense>
                    </DashboardLayout>
                  </ProtectedRoute>
                }
              />
            </Routes>
            </Suspense>
          </ChunkErrorBoundary>
        </Router>
      </SocketProvider>
    </ThemeProvider>
  );
}

export default App;
