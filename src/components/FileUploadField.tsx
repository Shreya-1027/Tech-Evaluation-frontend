import React, { useRef } from 'react';
import { Box, Button, Typography } from '@mui/material';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';

interface FileUploadFieldProps {
  label?: string;
  accept?: string;
  selectedFileName?: string;
  selectedFileMessage?: string;
  onFileSelected: (fileName: string, file: File) => void;
  disabled?: boolean;
}

export const FileUploadField: React.FC<FileUploadFieldProps> = ({
  label = 'Upload Resume / Document (PDF, DOCX)',
  accept = '.pdf,.doc,.docx',
  selectedFileName,
  selectedFileMessage = 'Resume selected',
  onFileSelected,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file.name, file);
      e.target.value = '';
    }
  };

  return (
    <Box
      onClick={() => {
        if (!disabled) inputRef.current?.click();
      }}
      sx={{
        border: '1.5px dashed var(--color-secondary)',
        borderRadius: '8px',
        backgroundColor: 'var(--color-bg-subtle)',
        p: 2,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        transition: 'background-color 150ms ease, border-color 150ms ease',
        '&:hover': disabled ? {} : {
          backgroundColor: 'var(--color-bg-hover)',
          borderColor: 'var(--color-primary)',
        },
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        disabled={disabled}
        onChange={handleFileChange}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, overflow: 'hidden' }}>
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: '8px',
            backgroundColor: 'var(--color-bg-card)',
            border: '1px solid var(--color-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--color-primary)',
            flexShrink: 0,
          }}
        >
          {selectedFileName ? <InsertDriveFileOutlinedIcon fontSize="small" /> : <UploadFileOutlinedIcon fontSize="small" />}
        </Box>
        <Box sx={{ overflow: 'hidden' }}>
          <Typography variant="body2" sx={{ fontWeight: 600, color: 'var(--color-text-primary)' }} noWrap>
            {selectedFileName || label}
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
            {selectedFileName ? selectedFileMessage : 'Click to attach PDF or DOCX (max 10 MB)'}
          </Typography>
        </Box>
      </Box>
      <Button
        variant="outlined"
        size="small"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          inputRef.current?.click();
        }}
      >
        Browse
      </Button>
    </Box>
  );
};
