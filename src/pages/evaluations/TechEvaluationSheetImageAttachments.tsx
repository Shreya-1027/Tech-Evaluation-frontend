import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import BrokenImageOutlinedIcon from '@mui/icons-material/BrokenImageOutlined';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { TechEvaluationSheetImage } from '../../types';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ACCEPTED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

interface TechEvaluationSheetImageAttachmentsProps {
  images: TechEvaluationSheetImage[];
  onImagesChange?: (images: TechEvaluationSheetImage[]) => void;
  readOnly?: boolean;
}

export const TechEvaluationSheetImageAttachments: React.FC<TechEvaluationSheetImageAttachmentsProps> = ({
  images,
  onImagesChange,
  readOnly = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [previewImage, setPreviewImage] = useState<TechEvaluationSheetImage | null>(null);

  const addFiles = (files: FileList | File[]) => {
    const accepted: TechEvaluationSheetImage[] = [];
    const errors: string[] = [];

    Array.from(files).forEach((file) => {
      const extension = file.name.split('.').pop()?.toLowerCase() || '';
      const isSupportedType =
        ACCEPTED_EXTENSIONS.has(extension) &&
        (!file.type || ACCEPTED_MIME_TYPES.has(file.type.toLowerCase()));

      if (!isSupportedType) {
        errors.push(`${file.name}: use PNG, JPG, JPEG, or WEBP.`);
      } else if (file.size === 0) {
        errors.push(`${file.name}: the file is empty.`);
      } else if (file.size > MAX_IMAGE_SIZE_BYTES) {
        errors.push(`${file.name}: maximum image size is 10 MB.`);
      } else {
        accepted.push({
          id: `sheet-image-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          type: file.type || `image/${extension}`,
          size: file.size,
          file,
        });
      }
    });

    if (accepted.length > 0) {
      onImagesChange?.([...images, ...accepted]);
    }
    setUploadError(errors.join(' '));
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addFiles(event.target.files);
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (!readOnly) addFiles(event.dataTransfer.files);
  };

  return (
    <Box sx={{ mt: 3 }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
        Screenshots & Supporting Images
      </Typography>
      <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 1.5 }}>
        PNG, JPG, JPEG, or WEBP · maximum 10 MB per image
      </Typography>

      {!readOnly && (
        <Box
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          sx={{
            border: `1.5px dashed ${isDragging ? 'var(--color-primary)' : 'var(--color-secondary)'}`,
            borderRadius: '8px',
            backgroundColor: isDragging ? 'var(--color-primary-soft-bg)' : 'var(--color-bg-subtle)',
            p: 2,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            mb: 2,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <AddPhotoAlternateOutlinedIcon sx={{ color: 'var(--color-primary)' }} />
            <Typography variant="body2">
              Drop images here, or use the upload button.
            </Typography>
          </Box>
          <Button
            variant="outlined"
            startIcon={<AddPhotoAlternateOutlinedIcon fontSize="small" />}
            onClick={() => inputRef.current?.click()}
          >
            Upload Images
          </Button>
          <input
            ref={inputRef}
            hidden
            multiple
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            onChange={handleInputChange}
          />
        </Box>
      )}

      {uploadError && (
        <Alert severity="error" onClose={() => setUploadError('')} sx={{ mb: 2 }}>
          {uploadError}
        </Alert>
      )}

      {images.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          No images attached.
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 1.5 }}>
          {images.map((image) => (
            <ImageThumbnail
              key={image.id}
              image={image}
              readOnly={readOnly}
              onPreview={() => setPreviewImage(image)}
              onRemove={() => onImagesChange?.(images.filter((item) => item.id !== image.id))}
            />
          ))}
        </Box>
      )}

      <Dialog
        open={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        maxWidth="lg"
        fullWidth
      >
        {previewImage && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Typography variant="subtitle1" component="span" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                {previewImage.name}
              </Typography>
              <IconButton aria-label="Close image preview" onClick={() => setPreviewImage(null)}>
                <CloseIcon />
              </IconButton>
            </DialogTitle>
            <DialogContent sx={{ textAlign: 'center', pb: 3 }}>
              <ImageFilePreview file={previewImage.file} alt={previewImage.name} large />
            </DialogContent>
          </>
        )}
      </Dialog>
    </Box>
  );
};

const ImageThumbnail: React.FC<{
  image: TechEvaluationSheetImage;
  readOnly: boolean;
  onPreview: () => void;
  onRemove: () => void;
}> = ({ image, readOnly, onPreview, onRemove }) => {
  const { imageUrl, error: previewError } = useImageObjectUrl(image.file);
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <Card variant="outlined" sx={{ overflow: 'hidden', position: 'relative' }}>
      <Box
        component="button"
        type="button"
        onClick={onPreview}
        aria-label={`Preview ${image.name}`}
        sx={{
          display: 'block',
          width: '100%',
          border: 0,
          p: 0,
          cursor: 'pointer',
          background: 'var(--color-bg-subtle)',
          aspectRatio: '4 / 3',
          overflow: 'hidden',
        }}
      >
        {imageUrl && !imageFailed ? (
          <img
            src={imageUrl}
            alt={image.name}
            onError={() => setImageFailed(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          previewError || imageFailed
            ? <BrokenImageOutlinedIcon sx={{ color: 'var(--color-error)' }} />
            : <Typography variant="caption">Loading preview…</Typography>
        )}
      </Box>
      <Box sx={{ p: 1, pr: readOnly ? 1 : 5 }}>
        <Tooltip title={image.name}>
          <Typography variant="caption" noWrap sx={{ display: 'block' }}>{image.name}</Typography>
        </Tooltip>
        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
          {(image.size / (1024 * 1024)).toFixed(2)} MB
        </Typography>
      </Box>
      {!readOnly && (
        <Tooltip title="Remove image">
          <IconButton
            size="small"
            aria-label={`Remove ${image.name}`}
            onClick={onRemove}
            sx={{ position: 'absolute', right: 4, bottom: 4 }}
          >
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Card>
  );
};

const ImageFilePreview: React.FC<{ file: File; alt: string; large?: boolean }> = ({
  file,
  alt,
  large = false,
}) => {
  const { imageUrl, error: previewError } = useImageObjectUrl(file);
  const [imageFailed, setImageFailed] = useState(false);
  if (previewError || imageFailed) {
    return (
      <Alert severity="error" sx={{ display: 'inline-flex' }}>
        This image could not be previewed.
      </Alert>
    );
  }
  if (!imageUrl) {
    return <Typography>Preparing preview…</Typography>;
  }
  return (
    <img
      src={imageUrl}
      alt={alt}
      onError={() => setImageFailed(true)}
      style={{
        maxWidth: '100%',
        maxHeight: large ? '75vh' : '100%',
        objectFit: 'contain',
      }}
    />
  );
};

const useImageObjectUrl = (file: File): { imageUrl: string | null; error: boolean } => {
  const [preview, setPreview] = useState<{ imageUrl: string | null; error: boolean }>({
    imageUrl: null,
    error: false,
  });

  useEffect(() => {
    let url: string;
    try {
      url = URL.createObjectURL(file);
      setPreview({ imageUrl: url, error: false });
    } catch {
      setPreview({ imageUrl: null, error: true });
      return;
    }
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return preview;
};
