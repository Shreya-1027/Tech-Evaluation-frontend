import React, { createContext, useCallback, useContext, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';

import { useAppTheme } from './ThemeContext';

type ToastSeverity = 'success' | 'error' | 'warning' | 'info';

interface ToastState {
  open: boolean;
  message: string;
  severity: ToastSeverity;
}

interface ToastContextValue {
  showToast: (message: string, severity?: ToastSeverity) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { tokens } = useAppTheme();
  const [toast, setToast] = useState<ToastState>({
    open: false,
    message: '',
    severity: 'success',
  });

  const showToast = useCallback((message: string, severity: ToastSeverity = 'success') => {
    setToast({ open: true, message, severity });
  }, []);

  const handleClose = () => {
    setToast((prev) => ({ ...prev, open: false }));
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <Snackbar
        open={toast.open}
        autoHideDuration={4000}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={handleClose}
          severity={toast.severity}
          variant="filled"
          iconMapping={{
            success: <CheckCircleOutlineIcon fontSize="small" />,
            error: <ErrorOutlineIcon fontSize="small" />,
            warning: <ErrorOutlineIcon fontSize="small" />,
            info: <InfoOutlinedIcon fontSize="small" />,
          }}
          sx={{
            borderRadius: 2,
            fontWeight: 600,
            backgroundColor:
              toast.severity === 'success'
                ? `var(--dk-toast-success, ${tokens.success})`
                : toast.severity === 'error'
                ? `var(--dk-toast-error, ${tokens.error})`
                : toast.severity === 'warning'
                ? tokens.pending
                : `var(--dk-toast-info, ${tokens.information})`,
            color: toast.severity === 'warning' ? `var(--dk-toast-warning-text, ${tokens.textPrimary})` : '#FFFFFF',
            boxShadow: tokens.glassShadow,
          }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
