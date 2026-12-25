import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { CheckoutsPage } from './pages/CheckoutsPage';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { ItemDetailPage } from './pages/ItemDetailPage';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/items" element={<InventoryPage />} />
        <Route path="/items/:id" element={<ItemDetailPage />} />
        <Route path="/checkouts" element={<CheckoutsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
