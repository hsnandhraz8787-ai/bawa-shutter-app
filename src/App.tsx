import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route } from "react-router-dom";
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

const queryClient = new QueryClient();

const App = () => (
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
            <Route path="/" element={<ProtectedRoute allow={["owner"]}><Index /></ProtectedRoute>} />
            <Route path="/cloud" element={<ProtectedRoute allow={["owner"]}><CloudSyncPage /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute allow={["owner"]}><SettingsPage /></ProtectedRoute>} />
            <Route path="/saved" element={<ProtectedRoute allow={["owner"]}><SavedQuotations /></ProtectedRoute>} />
            <Route path="/measurements" element={<ProtectedRoute allow={["owner"]}><SiteMeasurementsPage /></ProtectedRoute>} />
            <Route path="/orders" element={<ProtectedRoute allow={["owner"]}><BalanceSheetPage /></ProtectedRoute>} />
            <Route path="/billing" element={<ProtectedRoute allow={["owner"]}><BillingPage /></ProtectedRoute>} />
            <Route path="/gst" element={<ProtectedRoute allow={["owner"]}><GstSummaryPage /></ProtectedRoute>} />
            <Route path="/billing/:id" element={<ProtectedRoute allow={["owner"]}><BillEditor /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </HashRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
