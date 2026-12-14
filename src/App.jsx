import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { SocketProvider } from './context/SocketContext';

const Login = lazy(() => import('./pages/Login'));
const DashboardLayout = lazy(() => import('./components/DashboardLayout'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Products = lazy(() => import('./pages/Products'));
const Categories = lazy(() => import('./pages/Categories'));
const Drivers = lazy(() => import('./pages/Drivers'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Admins = lazy(() => import('./pages/Admins'));
const B2BVerification = lazy(() => import('./pages/B2BVerification'));
const B2BDeliveryAddressRequests = lazy(() => import('./pages/B2BDeliveryAddressRequests'));
const Users = lazy(() => import('./pages/Users'));
const Orders = lazy(() => import('./pages/Orders'));
const Pickups = lazy(() => import('./pages/Pickups'));
const Reviews = lazy(() => import('./pages/Reviews'));
const Deliveries = lazy(() => import('./pages/Deliveries'));
const Sellers = lazy(() => import('./pages/Sellers'));
const Payments = lazy(() => import('./pages/Payments'));
const SubCategories = lazy(() => import('./pages/SubCategories'));
const AddProduct = lazy(() => import('./pages/AddProduct'));
const EditProduct = lazy(() => import('./pages/EditProduct'));
const Cash = lazy(() => import('./pages/Cash'));
const Locations = lazy(() => import('./pages/Locations'));
const Notifications = lazy(() => import('./pages/Notifications'));
const PopupAds = lazy(() => import('./pages/PopupAds'));
const Banners = lazy(() => import('./pages/Banners'));
const Profile = lazy(() => import('./pages/Profile'));
const Sales = lazy(() => import('./pages/Sales'));
const Commissions = lazy(() => import('./pages/Commissions'));
const Reports = lazy(() => import('./pages/Reports'));
const Invoices = lazy(() => import('./pages/Invoices'));
const Settings = lazy(() => import('./pages/Settings'));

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
        <Router>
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
                          <Route path="/pickups" element={<Pickups />} />
                          <Route path="/invoices" element={<Invoices />} />
                          <Route path="/reports" element={<Reports />} />
                          <Route path="/products" element={<Products />} />
                          <Route path="/categories" element={<Categories />} />
                          <Route path="/subcategories" element={<SubCategories />} />
                          <Route path="/commissions" element={<Commissions />} />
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
        </Router>
      </SocketProvider>
    </ThemeProvider>
  );
}

export default App;
