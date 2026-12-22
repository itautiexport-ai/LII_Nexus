import { RouteErrorBoundary } from "../shared/components/RouteErrorBoundary";
import { useEffect } from "react";
import { RequestActivity } from "../shared/components/RequestActivity";
import { BrowserRouter } from "react-router-dom";
import AppRouter from "./router/AppRouter";

export default function App() {
  useEffect(() => { performance.mark("nexus-react-ready"); }, []);
  return (
    <BrowserRouter>
      <RequestActivity />
      <RouteErrorBoundary><AppRouter /></RouteErrorBoundary>
    </BrowserRouter>
  );
}
