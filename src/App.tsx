import { MotionConfig } from 'motion/react';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { BrowserRouter } from 'react-router-dom';
import { AppThemeProvider, useAppTheme } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { AppStateProvider } from './context/AppStateContext';
import { AppRoutes } from './routes/AppRoutes';

const ThemedShell: React.FC = () => {
  const { muiTheme } = useAppTheme();

  return (
    <ThemeProvider theme={muiTheme}>
      <CssBaseline />
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <AppStateProvider>
              <AppRoutes />
            </AppStateProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
};

export default function App() {
  return (
    <AppThemeProvider>
      <MotionConfig reducedMotion="user"><ThemedShell /></MotionConfig>
    </AppThemeProvider>
  );
}
