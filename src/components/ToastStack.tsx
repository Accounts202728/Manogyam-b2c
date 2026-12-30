import { X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export function ToastStack() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-16 md:bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto bg-[#181A1B] text-white px-3.5 py-2.5 rounded-lg shadow-lg flex items-start justify-between gap-2.5"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold leading-snug">{toast.title}</p>
            {toast.detail && (
              <p className="text-[11px] text-white/75 mt-0.5 truncate">
                {toast.detail}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="text-white/60 hover:text-white shrink-0 p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
