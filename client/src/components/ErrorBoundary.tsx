import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Evita pantalla en blanco si falla el renderizado de la interfaz. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Error no controlado en la interfaz:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-lg p-6 space-y-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              La interfaz encontró un problema inesperado
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Tus facturas guardadas no se pierden. Recarga la aplicación para continuar.
            </p>
          </div>
          <pre className="max-h-40 overflow-auto rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-red-700 whitespace-pre-wrap">
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={this.handleReload}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Recargar aplicación
          </button>
        </div>
      </div>
    );
  }
}
