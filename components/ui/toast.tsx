"use client";

import { Toast } from "@base-ui/react/toast";
import { AlertCircle, CheckCircle2, Info, LoaderCircle, X, TriangleAlert } from "lucide-react";

export const toastManager = Toast.createToastManager();

type ToastType = "success" | "info" | "warning" | "error" | "loading";

const toastIcons = {
  success: CheckCircle2,
  info: Info,
  warning: TriangleAlert,
  error: AlertCircle,
  loading: LoaderCircle,
} satisfies Record<ToastType, typeof Info>;

function ToastList() {
  const { toasts } = Toast.useToastManager();

  return (
    <Toast.Portal>
      <Toast.Viewport className="toast-viewport" aria-label="Notifications">
        {toasts.map((toast) => {
          const type = (typeof toast.type === "string" && toast.type in toastIcons ? toast.type : "info") as ToastType;
          const Icon = toastIcons[type];
          return (
            <Toast.Root key={toast.id} toast={toast} className={`app-toast app-toast-${type}`}>
              <span className="app-toast-icon" aria-hidden="true"><Icon size={17} /></span>
              <Toast.Content className="app-toast-content">
                <Toast.Title className="app-toast-title" />
                {toast.description && <Toast.Description className="app-toast-description" />}
              </Toast.Content>
              <Toast.Close className="app-toast-close" aria-label="Dismiss notification"><X size={15} /></Toast.Close>
            </Toast.Root>
          );
        })}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  return (
    <Toast.Provider toastManager={toastManager} timeout={5000} limit={4}>
      {children}
      <ToastList />
    </Toast.Provider>
  );
}

export function showToast(type: ToastType, title: string, description?: string, timeout = 5000) {
  toastManager.add({ type, title, description, timeout });
}
