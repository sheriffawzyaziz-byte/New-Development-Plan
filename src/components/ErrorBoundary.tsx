import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { FirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  firestoreInfo: FirestoreErrorInfo | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      firestoreInfo: null,
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const rawMsg = error instanceof Error ? error.message : String(error);
    let firestoreInfo: FirestoreErrorInfo | null = null;
    try {
      const parsed = JSON.parse(rawMsg) as Partial<FirestoreErrorInfo>;
      if (parsed && typeof parsed.error === 'string' && parsed.operationType) {
        firestoreInfo = parsed as FirestoreErrorInfo;
      }
    } catch {
      // standard runtime error
    }

    return {
      hasError: true,
      message: firestoreInfo ? firestoreInfo.error : rawMsg,
      firestoreInfo,
    };
  }

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isAr =
      typeof document !== 'undefined' && document.documentElement.lang === 'ar';

    return (
      <div className="min-h-screen bg-[var(--tb-bg,#0f172a)] text-[var(--tb-tx,#f8fafc)] flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-rose-500/30 bg-[var(--tb-s1,#1e293b)] p-6 shadow-xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-bold">
                {isAr
                  ? 'تعذر إتمام العملية السحابية'
                  : 'Cloud Sync Operation Interrupted'}
              </h1>
              <p className="text-sm text-[var(--tb-mu,#94a3b8)] mt-1">
                {isAr
                  ? 'حدث خطأ في الاتصال أو صلاحيات قاعدة البيانات السحابية. يمكنك إعادة تحميل مساحة العمل بأمان.'
                  : 'A cloud persistence or permission error occurred. You can safely reload the workspace.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-black/20 border border-[var(--tb-ln,rgba(255,255,255,0.1))] p-3 text-xs font-mono-num text-rose-300 break-words">
            {this.state.message}
            {this.state.firestoreInfo?.path ? (
              <div className="mt-1 text-[var(--tb-mu,#94a3b8)]">
                {this.state.firestoreInfo.operationType.toUpperCase()} ·{' '}
                {this.state.firestoreInfo.path}
              </div>
            ) : null}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{isAr ? 'إعادة تحميل التطبيق' : 'Reload Workspace'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
