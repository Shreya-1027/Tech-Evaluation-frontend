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
            background:
              toast.severity === 'success'
                ? 'linear-gradient(135deg, #1E7848 0%, #145432 100%)'
                : toast.severity === 'error'
                ? 'linear-gradient(135deg, #B83B3B 0%, #8C2626 100%)'
                : toast.severity === 'warning'
                ? 'linear-gradient(135deg, #D4AE42 0%, #B89028 100%)'
                : tokens.primaryGloss,
            color: toast.severity === 'warning' ? '#241E22' : '#FFFFFF',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2), 0 6px 20px rgba(36, 26, 28, 0.22)',
          }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
