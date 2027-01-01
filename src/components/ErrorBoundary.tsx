import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || "Unexpected error" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("App ErrorBoundary caught:", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-background grid place-items-center p-6 text-center">
        <div className="max-w-sm w-full rounded-2xl border bg-card p-6 shadow-sm space-y-4">
          <AlertTriangle className="h-10 w-10 mx-auto text-destructive" />
          <div className="space-y-1">
            <h1 className="text-lg font-extrabold">Kuch gadbad ho gayi</h1>
            <p className="text-xs text-muted-foreground">
              Aapka saara data safe hai. Neeche Refresh ya Home dabakar dobara khol lo.
            </p>
            {this.state.message && (
              <p className="text-[11px] font-mono text-destructive/80 bg-muted rounded-lg p-2 break-words mt-2">
                {this.state.message}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.hash = "#/";
              }}
            >
              <Home className="mr-1.5 h-4 w-4" /> Home
            </Button>
            <Button onClick={() => window.location.reload()}>
              <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
