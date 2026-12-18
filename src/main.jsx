import { Component, StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import {
  clearAllMobileStorage,
  isBenignBrowserWarning,
} from './utils/mobileSafe';

function MobileRecoveryScreen({ title, message, stack, onRecover }) {
  const handleResetAndReload = () => {
    clearAllMobileStorage();
    try {
      window.location.reload(true);
    } catch {
      window.location.reload();
    }
  };

  return (
    <div
      role="alert"
      style={{
        minHeight: '100vh',
        backgroundColor: '#F4F7FB',
        color: '#0F172A',
        padding: '16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'system-ui, -apple-system, Roboto, sans-serif',
      }}
      className="flex min-h-screen w-full items-start justify-center overflow-y-auto bg-[#F4F7FB] p-4 text-[#0F172A] sm:items-center"
    >
      <div
        style={{
          width: '100%',
          maxWidth: '520px',
          backgroundColor: '#FFFFFF',
          border: '1px solid #FECACA',
          borderRadius: '24px',
          padding: '20px',
          boxShadow: '0 12px 36px rgba(15,23,42,0.08)',
        }}
        className="w-full max-w-lg space-y-4 rounded-3xl border border-[#FECACA] bg-white p-5 shadow-[0_12px_36px_rgba(15,23,42,0.08)]"
      >
        <div className="space-y-1">
          <div
            style={{ color: '#B91C1C', fontSize: '11px', fontWeight: 700 }}
            className="font-mono text-[11px] font-bold tracking-wider text-[#B91C1C] uppercase"
          >
            NammaCivic OS · Mobile Error Guard
          </div>
          <h1
            style={{ fontSize: '18px', fontWeight: 800, margin: '4px 0' }}
            className="text-lg font-extrabold text-[#0F172A]"
          >
            {title || 'App hit an unexpected error'}
          </h1>
          <p style={{ fontSize: '12px', color: '#475569' }} className="text-xs text-[#475569]">
            {message || 'Unknown runtime error.'}
          </p>
        </div>

        <pre
          style={{
            maxHeight: '40vh',
            overflow: 'auto',
            borderRadius: '14px',
            border: '1px solid #E2E8F0',
            backgroundColor: '#F8FAFC',
            padding: '12px',
            fontSize: '11px',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
          className="max-h-[40dvh] overflow-auto rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap text-[#334155]"
        >
          {stack || message || 'No stack trace available.'}
        </pre>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }} className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleResetAndReload}
            style={{
              minHeight: '44px',
              flex: '1 1 auto',
              backgroundColor: '#1A73E8',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '9999px',
              padding: '10px 18px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1557B0]"
          >
            Reset Storage &amp; Reload
          </button>
          {onRecover && (
            <button
              type="button"
              onClick={onRecover}
              style={{
                minHeight: '44px',
                backgroundColor: '#FFFFFF',
                color: '#0F172A',
                border: '1px solid #CBD5E1',
                borderRadius: '9999px',
                padding: '10px 18px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              Retry Render
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

class TopLevelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, componentStack: '' };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[NammaCivic RootErrorBoundary]', error, errorInfo);
    this.setState({ componentStack: errorInfo?.componentStack || '' });
  }

  render() {
    if (this.state.error) {
      const stack = [this.state.error?.stack, this.state.componentStack]
        .filter(Boolean)
        .join('\n\n');
      return (
        <MobileRecoveryScreen
          title="Render Crash Prevented"
          message={this.state.error?.message || String(this.state.error)}
          stack={stack}
          onRecover={() => this.setState({ error: null, componentStack: '' })}
        />
      );
    }
    return this.props.children;
  }
}

function RootMobileGuard({ children }) {
  useEffect(() => {
    try {
      window.__ncMarkMounted?.();
    } catch {
      // ignore
    }

    const logBackgroundError = (kind, msg, stack) => {
      if (isBenignBrowserWarning(msg)) return;
      console.error(`[NammaCivic ${kind}]`, msg, stack);
    };

    const onPreloadError = () => {
      try {
        const key = 'nc_chunk_reload_attempted';
        if (!window.sessionStorage?.getItem(key)) {
          window.sessionStorage?.setItem(key, '1');
          window.location.reload();
        }
      } catch {
        // ignore storage restrictions
      }
    };

    const onWindowError = (event) => {
      const msgStr = event?.error?.message || String(event?.message || 'Script error');
      const stack =
        event?.error?.stack ||
        `${event?.filename || ''}:${event?.lineno || 0}:${event?.colno || 0}`;
      logBackgroundError('window.onerror', msgStr, stack);
    };

    const onUnhandledRejection = (event) => {
      const reason = event?.reason;
      const msg = reason?.message || String(reason || 'Unhandled promise rejection');
      const stack = reason?.stack || msg;
      logBackgroundError('unhandledrejection', msg, stack);
      event?.preventDefault?.();
    };

    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('vite:preloadError', onPreloadError);
    return () => {
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('vite:preloadError', onPreloadError);
    };
  }, []);

  return children;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TopLevelErrorBoundary>
      <RootMobileGuard>
        <App />
      </RootMobileGuard>
    </TopLevelErrorBoundary>
  </StrictMode>,
);
