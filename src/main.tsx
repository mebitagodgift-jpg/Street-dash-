import { Component, ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Street Dash 3D runtime error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-950 text-white p-6">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-white/15 p-6 text-center shadow-2xl">
            <h1 className="font-display text-2xl font-bold text-white mb-2">
              STREET DASH <span className="text-amber-400">3D</span>
            </h1>
            <p className="text-sm text-slate-300 mb-4">
              Could not start the 3D graphics engine on this browser.
            </p>
            <p className="text-xs text-slate-400 mb-5 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[46px] rounded-xl bg-amber-400 text-slate-950 font-bold cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
