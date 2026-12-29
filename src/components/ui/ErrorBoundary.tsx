import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { Component, Fragment, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
  title?: string;
  description?: string;
  onRetry?: () => void;
  onReturnHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  retryCount: number;
}

/**
 * Reusable React ErrorBoundary that isolates rendering and lazy-chunk failures
 * without exposing stack traces or internal runtime details to end users.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    retryCount: 0,
  };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleRetry = (): void => {
    this.setState((prev) => ({
      hasError: false,
      retryCount: prev.retryCount + 1,
    }));
    this.props.onRetry?.();
  };

  private handleReturnHome = (): void => {
    this.setState({ hasError: false });
    this.props.onReturnHome?.();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return (
        <Fragment key={this.state.retryCount}>{this.props.children}</Fragment>
      );
    }

    const title = this.props.title ?? 'Unable to load this CityPulse module';
    const description =
      this.props.description ??
      'A temporary module loading or display issue occurred. Retry loading the view, or return to the City Overview.';

    return (
      <div className="flex min-h-[320px] items-center justify-center p-6">
        <section
          role="alert"
          className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-xs sm:p-7"
        >
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold tracking-wider text-rose-700 uppercase">
                Module Recovery
              </p>
              <h1 className="mt-1 text-lg font-bold text-slate-900">{title}</h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {description}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry loading view
            </button>

            {this.props.onReturnHome ? (
              <button
                type="button"
                onClick={this.handleReturnHome}
                className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                Return to Overview
              </button>
            ) : null}
          </div>
        </section>
      </div>
    );
  }
}
