import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route } from "react-router-dom";
import DashboardPage from "./pages/DashboardPage";
import CustomersPage from "./pages/CustomersPage";
import CustomerDetailPage from "./pages/CustomerDetailPage";
import FollowUpsPage from "./pages/FollowUpsPage";
import Index from "./pages/Index";
import SettingsPage from "./pages/SettingsPage";
import SavedQuotations from "./pages/SavedQuotations";
import SiteMeasurementsPage from "./pages/SiteMeasurementsPage";
import Login from "./pages/Login";
import BillingPage from "./pages/BillingPage";
import GstSummaryPage from "./pages/GstSummaryPage";
import BillEditor from "./pages/BillEditor";
import BalanceSheetPage from "./pages/BalanceSheetPage";
import CloudSyncPage from "./pages/CloudSyncPage";
import NotFound from "./pages/NotFound";
import { AuthProvider } from "./contexts/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import PwaRegistration from "./components/PwaRegistration";
import CloudSyncBoot from "./components/CloudSyncBoot";
import AppShell from "./components/AppShell";
import ErrorBoundary from "./components/ErrorBoundary";

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <PwaRegistration />
        <HashRouter>
        <AuthProvider>
          <CloudSyncBoot />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<ProtectedRoute allow={["owner"]}><AppShell><DashboardPage /></AppShell></ProtectedRoute>} />
            <Route path="/customers" element={<ProtectedRoute allow={["owner"]}><AppShell><CustomersPage /></AppShell></ProtectedRoute>} />
            <Route path="/customers/:key" element={<ProtectedRoute allow={["owner"]}><AppShell><CustomerDetailPage /></AppShell></ProtectedRoute>} />
            <Route path="/followups" element={<ProtectedRoute allow={["owner"]}><AppShell><FollowUpsPage /></AppShell></ProtectedRoute>} />
            <Route path="/quote" element={<ProtectedRoute allow={["owner"]}><AppShell><Index /></AppShell></ProtectedRoute>} />
            <Route path="/cloud" element={<ProtectedRoute allow={["owner"]}><AppShell><CloudSyncPage /></AppShell></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute allow={["owner"]}><AppShell><SettingsPage /></AppShell></ProtectedRoute>} />
            <Route path="/saved" element={<ProtectedRoute allow={["owner"]}><AppShell><SavedQuotations /></AppShell></ProtectedRoute>} />
            <Route path="/measurements" element={<ProtectedRoute allow={["owner"]}><AppShell><SiteMeasurementsPage /></AppShell></ProtectedRoute>} />
            <Route path="/orders" element={<ProtectedRoute allow={["owner"]}><AppShell><BalanceSheetPage /></AppShell></ProtectedRoute>} />
            <Route path="/billing" element={<ProtectedRoute allow={["owner"]}><AppShell><BillingPage /></AppShell></ProtectedRoute>} />
            <Route path="/gst" element={<ProtectedRoute allow={["owner"]}><AppShell><GstSummaryPage /></AppShell></ProtectedRoute>} />
            <Route path="/billing/:id" element={<ProtectedRoute allow={["owner"]}><AppShell hideBottomNav><BillEditor /></AppShell></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </HashRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
