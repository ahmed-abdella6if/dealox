import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import SiteLayout from './components/layout/SiteLayout';
import HomePage from './pages/HomePage';
import ListingPage from './pages/ListingPage';
import BrandsPage from './pages/BrandsPage';
import BrandPage from './pages/BrandPage';
import CategoriesPage from './pages/CategoriesPage';
import CategoryPage from './pages/CategoryPage';
import ProductPage from './pages/ProductPage';
import SearchPage from './pages/SearchPage';
import NotFoundPage from './pages/NotFoundPage';
import LegalPage from './pages/LegalPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import OrderConfirmationPage from './pages/OrderConfirmationPage';
import ReturnRequestPage from './pages/ReturnRequestPage';
import { Spinner } from './components/ui/States';
import { trackPageView } from './lib/analytics';

// Admin is code-split so visitors never download dashboard code.
const AdminApp = lazy(() => import('./admin/AdminApp'));

function RouteEffects() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash]);
  useEffect(() => {
    const id = setTimeout(() => trackPageView(pathname + search, document.title), 50);
    return () => clearTimeout(id);
  }, [pathname, search]);
  return null;
}

export default function App() {
  return (
    <>
      <RouteEffects />
      <Routes>
        <Route
          path="/admin/*"
          element={
            <Suspense
              fallback={
                <div className="grid min-h-screen place-items-center">
                  <Spinner className="h-6 w-6 text-ink-500" />
                </div>
              }
            >
              <AdminApp />
            </Suspense>
          }
        />
        <Route element={<SiteLayout />}>
          <Route index element={<HomePage />} />
          <Route path="deals" element={<ListingPage preset="deals" />} />
          <Route path="new" element={<ListingPage preset="new" />} />
          <Route path="best-discounts" element={<ListingPage preset="best" />} />
          <Route path="popular" element={<ListingPage preset="popular" />} />
          <Route path="brands" element={<BrandsPage />} />
          <Route path="brands/:slug" element={<BrandPage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="categories/:slug" element={<CategoryPage />} />
          <Route path="categories/:slug/:gender" element={<CategoryPage />} />
          <Route path="product/:slug" element={<ProductPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="privacy" element={<LegalPage key="privacy" page="privacy" />} />
          <Route path="terms" element={<LegalPage key="terms" page="terms" />} />
          <Route path="affiliate-disclosure" element={<LegalPage key="affiliate" page="affiliate" />} />
          <Route path="contact" element={<LegalPage key="contact" page="contact" />} />
          <Route path="returns-policy" element={<LegalPage key="returns" page="returns" />} />
          <Route path="returns" element={<ReturnRequestPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="order/:reference" element={<OrderConfirmationPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
