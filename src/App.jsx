import { Toaster } from 'react-hot-toast';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { SeasonProvider } from './context/SeasonContext.jsx';
import { ThemeProvider, useTheme } from './context/ThemeContext.jsx';
import AdminPage from './pages/AdminPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import LiveAuctionPage from './pages/LiveAuctionPage.jsx';
import PlayersPage from './pages/PlayersPage.jsx';
import TeamDetailPage from './pages/TeamDetailPage.jsx';
import TeamsPage from './pages/TeamsPage.jsx';

function AppRoutes() {
  const { isDark } = useTheme();

  return (
    <>
      <Layout>
        <Routes>
          <Route path="/" element={<Navigate to="/auction" replace />} />
          <Route path="/auction" element={<LiveAuctionPage />} />
          <Route path="/players" element={<PlayersPage />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/teams/:teamId" element={<TeamDetailPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="*" element={<Navigate to="/auction" replace />} />
        </Routes>
      </Layout>
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: isDark
            ? {
                background: '#0f172a',
                color: '#f8fafc',
                border: '1px solid #334155',
              }
            : {
                background: '#ffffff',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
              },
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <SeasonProvider>
            <AppRoutes />
          </SeasonProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}


//  adding testing comment