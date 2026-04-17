import { Switch, Route, Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider, useAuth } from "@/lib/auth";
import Layout from "@/components/Layout";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import CRM from "@/pages/CRM";
import QuoteBuilder from "@/pages/QuoteBuilder";
import Inventory from "@/pages/Inventory";
import WorkOrders from "@/pages/WorkOrders";
import Agents from "@/pages/Agents";
import PurchaseOrders from "@/pages/PurchaseOrders";
import Reporting from "@/pages/Reporting";
import TimeClock from "@/pages/TimeClock";
import VinDecoder from "@/pages/VinDecoder";
import Leads from "@/pages/Leads";
import Vehicles from "@/pages/Vehicles";
import CadBuilder from "@/pages/CadBuilder";
import NotFound from "@/pages/not-found";

function AuthenticatedApp() {
  const { user } = useAuth();

  if (!user) return <Login />;

  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/crm" component={CRM} />
        <Route path="/quotes" component={QuoteBuilder} />
        <Route path="/inventory" component={Inventory} />
        <Route path="/work-orders" component={WorkOrders} />
        <Route path="/agents" component={Agents} />
        <Route path="/purchase-orders" component={PurchaseOrders} />
        <Route path="/reporting" component={Reporting} />
        <Route path="/timeclock" component={TimeClock} />
        <Route path="/vin-decoder" component={VinDecoder} />
        <Route path="/leads" component={Leads} />
        <Route path="/vehicles" component={Vehicles} />
        <Route path="/cad-builder" component={CadBuilder} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router hook={useHashLocation}>
          <AuthenticatedApp />
        </Router>
      </AuthProvider>
      <Toaster />
    </QueryClientProvider>
  );
}
