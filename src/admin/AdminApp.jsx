import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { AuthProvider, useAuth } from './auth';
import AdminLayout from './AdminLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ProductsPage from './pages/ProductsPage';
import ProductEditorPage from './pages/ProductEditorPage';
import DealsPage from './pages/DealsPage';
import BrandsAdminPage from './pages/BrandsAdminPage';
import CategoriesAdminPage from './pages/CategoriesAdminPage';
import PromotionsPage from './pages/PromotionsPage';
import OffersPage from './pages/OffersPage';
import SiteSettingsPage from './pages/SiteSettingsPage';
import SubscribersPage from './pages/SubscribersPage';
import OrdersPage from './pages/OrdersPage';
import OrderDetailPage from './pages/OrderDetailPage';
import ReturnsPage from './pages/ReturnsPage';
import ReturnDetailPage from './pages/ReturnDetailPage';
import { Spinner } from '../components/ui/States';
import { EmptyState } from '../components/ui/States';

function RequireAdmin({ children }) {
  const { loading, session, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-cream-50">
        <Spinner className="h-6 w-6 text-ink-500" />
      </div>
    );
  }
  if (!session || !isAdmin) return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.hash }} />;
  return children;
}

export default function AdminApp() {
  return (
    <AuthProvider>
      <Helmet>
        <title>Admin | dealox</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="products/new" element={<ProductEditorPage />} />
          <Route path="products/:id/edit" element={<ProductEditorPage />} />
          <Route path="deals" element={<DealsPage />} />
          <Route path="brands" element={<BrandsAdminPage />} />
          <Route path="categories" element={<CategoriesAdminPage />} />
          <Route path="promotions" element={<PromotionsPage />} />
          <Route path="offers" element={<OffersPage />} />
          <Route path="settings" element={<SiteSettingsPage />} />
          <Route path="subscribers" element={<SubscribersPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:id" element={<OrderDetailPage />} />
          <Route path="returns" element={<ReturnsPage />} />
          <Route path="returns/:id" element={<ReturnDetailPage />} />
          <Route path="*" element={<EmptyState title="404" text="This admin page does not exist." />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
