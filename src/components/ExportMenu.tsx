import React, { useState } from 'react';
import { Button, ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import TableViewOutlinedIcon from '@mui/icons-material/TableViewOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

export type ExportFormat = 'xlsx' | 'pdf' | 'docx';

interface ExportMenuProps {
  onExport: (format: ExportFormat) => void | Promise<void>;
  disabled?: boolean;
  label?: string;
}

export const ExportMenu: React.FC<ExportMenuProps> = ({
  onExport,
  disabled = false,
  label = 'Export',
}) => {
  const { currentUser } = useAuth();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const hideWord = currentUser?.role === UserRole.EVALUATOR_ADMIN;

  const handleSelect = async (format: ExportFormat) => {
    setAnchorEl(null);
    await onExport(format);
  };

  return (
    <>
      <Button
        variant="outlined"
        size="small"
        startIcon={<DownloadOutlinedIcon />}
        disabled={disabled}
        onClick={(event) => setAnchorEl(event.currentTarget)}
        aria-controls={anchorEl ? 'admin-export-menu' : undefined}
        aria-haspopup="menu"
        aria-expanded={anchorEl ? 'true' : undefined}
      >
        {label}
      </Button>
      <Menu
        id="admin-export-menu"
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        slotProps={{ list: { 'aria-label': 'Export format' } }}
      >
        <MenuItem onClick={() => void handleSelect('xlsx')}>
          <ListItemIcon><TableViewOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Export as Excel</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => void handleSelect('pdf')}>
          <ListItemIcon><PictureAsPdfOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText>Export as PDF</ListItemText>
        </MenuItem>
        {!hideWord && (
          <MenuItem onClick={() => void handleSelect('docx')}>
            <ListItemIcon><DescriptionOutlinedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>Export as Word</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
};
