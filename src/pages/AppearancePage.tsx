import React from 'react';
import { Box, Typography } from '@mui/material';
import { PageTransition } from '../components/PageTransition';
import { AppearanceGeneralTab } from './admin/settings/AppearanceGeneralTab';

export const AppearancePage: React.FC = () => (
  <PageTransition>
    <Box sx={{ mb: 3 }}>
      <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
        Themes & Appearance
      </Typography>
      <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
        Choose your display mode and colour palette. Changes apply across all portals.
      </Typography>
    </Box>
    <Box sx={{ maxWidth: 980 }}>
      <AppearanceGeneralTab themeOnly />
    </Box>
  </PageTransition>
);
