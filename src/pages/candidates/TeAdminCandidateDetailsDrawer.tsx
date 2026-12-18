import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Drawer,
  IconButton,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import { StatusBadge } from '../../components/StatusBadge';
import { candidatesApi } from '../../services/apiClient';
import { CandidateDto } from '../../types';
import { formatDateTime, toTeAdminCandidateStatus } from '../../utils/formatters';
import { buildCandidateResumePdfBytes, buildJobDescriptionPdfBytes } from '../../utils/pdfExport';
import { getCandidateJobDescription, prepareCandidateDocument } from './candidateDocumentStorage';

type DocTab = 'resume' | 'jd';

interface LoadedDocument {
  name: string;
  size: number;
  contentType: string;
  blob: Blob;
  previewUrl: string;
  canEmbed: boolean;
}

interface TeAdminCandidateDetailsDrawerProps {
  open: boolean;
  candidate: CandidateDto | null;
  onClose: () => void;
}

const formatFileSize = (size: number) => {
  if (!Number.isFinite(size) || size <= 0) return '—';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
};

const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

const revokeUrl = (url?: string | null) => {
  if (url) window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

const downloadBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const openBlobInNewTab = (blob: Blob) => {
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

function buildGeneratedResumePdf(candidate: CandidateDto, resumeText: string): LoadedDocument {
  const pdfBytes = buildCandidateResumePdfBytes({
    candidateName: candidate.name,
    appliedPosition: candidate.appliedPosition,
    clientName: candidate.clientName,
    email: candidate.email,
    phone: candidate.phone,
    requiredSkills: candidate.primarySkills || [],
    resumeText,
  });
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  const name = `${(candidate.resumeName || `${candidate.name.replace(/\s+/g, '_')}_Resume`).replace(/\.[^.]+$/, '')}.pdf`;
  return {
    name,
    size: blob.size,
    contentType: 'application/pdf',
    blob,
    previewUrl: URL.createObjectURL(blob),
    canEmbed: true,
  };
}

function fallbackResumeText(candidate: CandidateDto): string {
  const skills = (candidate.primarySkills || []).join(', ') || 'Relevant technical skills';
  return [
    candidate.name,
    candidate.appliedPosition ? `Target Role: ${candidate.appliedPosition}` : '',
    candidate.clientName ? `Client Engagement: ${candidate.clientName}` : '',
    candidate.email ? `Email: ${candidate.email}` : '',
    candidate.phone ? `Phone: ${candidate.phone}` : '',
    '',
    'Professional Summary',
    `${candidate.name} is a technical candidate under evaluation for ${candidate.appliedPosition || 'the open role'}.`,
    '',
    'Core Skills',
    skills,
    '',
    'Experience Highlights',
    `• Hands-on delivery aligned to ${candidate.appliedPosition || 'the role requirements'}.`,
    '• Strong collaboration with recruiting and evaluation stakeholders.',
    '• Ready for structured technical assessment and discussion.',
  ].filter(Boolean).join('\n');
}

async function loadResumeDocument(candidate: CandidateDto): Promise<LoadedDocument | null> {
  const inlineText = candidate.resumeText?.trim() || '';

  // Prefer inline resume text (Evaluation Request path) — always produces a previewable PDF.
  if (inlineText) {
    return buildGeneratedResumePdf(candidate, inlineText);
  }

  try {
    if (candidate.hasResumeFile || candidate.resumeName || candidate.id) {
      const response = await candidatesApi.resume(candidate.id, candidate.resumeName || 'resume.txt');
      const fileName = response.fileName || candidate.resumeName || 'resume.txt';
      const lowerName = fileName.toLowerCase();
      const contentType = (response.contentType || '').toLowerCase();
      const isRealPdf = contentType.includes('pdf');
      const isText = contentType.startsWith('text/') || lowerName.endsWith('.txt');

      if (isRealPdf) {
        try {
          const prepared = await prepareCandidateDocument(
            response.blob,
            lowerName.endsWith('.pdf') ? fileName : `${fileName}.pdf`,
            'application/pdf'
          );
          return {
            name: prepared.name,
            size: prepared.blob.size,
            contentType: 'application/pdf',
            blob: prepared.blob,
            previewUrl: URL.createObjectURL(prepared.blob),
            canEmbed: true,
          };
        } catch {
          // Invalid PDF bytes — fall through.
        }
      }

      const remoteText = (await response.blob.text()).trim();
      if (remoteText && !remoteText.includes('%PDF-')) {
        return buildGeneratedResumePdf(candidate, remoteText);
      }

      if (!isRealPdf && !isText && response.blob.size > 0) {
        return {
          name: fileName,
          size: response.blob.size,
          contentType: response.contentType || 'application/octet-stream',
          blob: response.blob,
          previewUrl: URL.createObjectURL(response.blob),
          canEmbed: false,
        };
      }
    }
  } catch {
    // Fall through to generated preview.
  }

  if (candidate.resumeUrl) {
    return {
      name: candidate.resumeName || 'Resume',
      size: 0,
      contentType: 'application/octet-stream',
      blob: new Blob(),
      previewUrl: candidate.resumeUrl,
      canEmbed: false,
    };
  }

  return buildGeneratedResumePdf(candidate, fallbackResumeText(candidate));
}

function fallbackJobDescription(candidate: CandidateDto): string {
  const skills = [...(candidate.primarySkills || []), ...(candidate.secondarySkills || [])];
  return [
    `Job Title: ${candidate.appliedPosition || 'Technical Role'}`,
    `Client: ${candidate.clientName || '—'}`,
    candidate.requiredExperienceYears ? `Experience: ${candidate.requiredExperienceYears}+ years` : '',
    '',
    'Role Overview',
    `We are evaluating candidates for ${candidate.appliedPosition || 'this technical role'} supporting ${candidate.clientName || 'the client engagement'}.`,
    '',
    'Key Responsibilities',
    '• Deliver high-quality technical solutions aligned to project goals.',
    '• Collaborate with stakeholders across recruiting and engineering.',
    '• Participate in design, implementation, and troubleshooting discussions.',
    '',
    'Required Skills',
    skills.length ? skills.map((skill) => `• ${skill}`).join('\n') : '• Strong fundamentals in the target technology stack',
    '',
    'Evaluation Focus',
    'Technical depth, problem-solving approach, communication, and role fit.',
  ].filter(Boolean).join('\n');
}

async function loadJdDocument(candidate: CandidateDto): Promise<LoadedDocument | null> {
  try {
    const stored = await getCandidateJobDescription(candidate.id);
    if (stored) {
      const isPdf = stored.type.includes('pdf') || stored.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        const prepared = await prepareCandidateDocument(stored.blob, stored.name, 'application/pdf').catch(() => null);
        if (prepared) {
          return {
            name: stored.name,
            size: prepared.blob.size,
            contentType: 'application/pdf',
            blob: prepared.blob,
            previewUrl: URL.createObjectURL(prepared.blob),
            canEmbed: true,
          };
        }
      } else {
        return {
          name: stored.name,
          size: stored.size,
          contentType: stored.type,
          blob: stored.blob,
          previewUrl: URL.createObjectURL(stored.blob),
          canEmbed: false,
        };
      }
    }
  } catch {
    // Fall through to text JD
  }

  const jobDescription = candidate.jobDescription?.trim() || fallbackJobDescription(candidate);
  const pdfBytes = buildJobDescriptionPdfBytes({
    candidateName: candidate.name,
    appliedPosition: candidate.appliedPosition,
    clientName: candidate.clientName,
    requiredSkills: [...(candidate.primarySkills || []), ...(candidate.secondarySkills || [])],
    jobDescription,
  });
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  const name = `${(candidate.appliedPosition || 'Job').replace(/\s+/g, '_')}_Description.pdf`;
  return {
    name,
    size: blob.size,
    contentType: 'application/pdf',
    blob,
    previewUrl: URL.createObjectURL(blob),
    canEmbed: true,
  };
}

export const TeAdminCandidateDetailsDrawer: React.FC<TeAdminCandidateDetailsDrawerProps> = ({
  open,
  candidate,
  onClose,
}) => {
  const [tab, setTab] = useState<DocTab>('resume');
  const [resumeDoc, setResumeDoc] = useState<LoadedDocument | null>(null);
  const [jdDoc, setJdDoc] = useState<LoadedDocument | null>(null);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [jdLoading, setJdLoading] = useState(false);
  const [resumeError, setResumeError] = useState('');
  const [jdError, setJdError] = useState('');

  const interviewLabel = useMemo(() => {
    if (!candidate?.scheduledStart) return 'Not scheduled';
    return formatDateTime(
      candidate.scheduledStart,
      candidate.market === 'US' ? 'America/New_York' : candidate.market === 'UK' ? 'Europe/London' : 'Asia/Kolkata'
    );
  }, [candidate]);

  useEffect(() => {
    if (!open) setTab('resume');
  }, [open]);

  const candidateDocKey = candidate
    ? [
        candidate.id,
        candidate.resumeName || '',
        candidate.resumeText?.slice(0, 40) || '',
        candidate.jobDescription?.slice(0, 40) || '',
        candidate.hasResumeFile ? '1' : '0',
      ].join('|')
    : '';

  useEffect(() => {
    let cancelled = false;
    let resumeUrl: string | null = null;
    let jdUrl: string | null = null;

    const run = async () => {
      setResumeDoc(null);
      setJdDoc(null);
      setResumeError('');
      setJdError('');
      if (!candidate || !open) return;

      setResumeLoading(true);
      setJdLoading(true);
      try {
        const resume = await loadResumeDocument(candidate);
        if (cancelled) {
          revokeUrl(resume?.previewUrl);
          return;
        }
        resumeUrl = resume?.previewUrl || null;
        setResumeDoc(resume);
      } catch (error) {
        if (!cancelled) setResumeError(error instanceof Error ? error.message : 'Unable to load resume.');
      } finally {
        if (!cancelled) setResumeLoading(false);
      }

      try {
        const jd = await loadJdDocument(candidate);
        if (cancelled) {
          revokeUrl(jd?.previewUrl);
          return;
        }
        jdUrl = jd?.previewUrl || null;
        setJdDoc(jd);
      } catch (error) {
        if (!cancelled) setJdError(error instanceof Error ? error.message : 'Unable to load job description.');
      } finally {
        if (!cancelled) setJdLoading(false);
      }
    };

    void run();

    return () => {
      cancelled = true;
      revokeUrl(resumeUrl);
      revokeUrl(jdUrl);
    };
    // Intentionally key off stable document fields to avoid blanking the preview on object identity churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidateDocKey, open]);

  const activeDoc = tab === 'resume' ? resumeDoc : jdDoc;
  const activeLoading = tab === 'resume' ? resumeLoading : jdLoading;
  const activeError = tab === 'resume' ? resumeError : jdError;
  const emptyLabel = tab === 'resume' ? 'Resume not uploaded.' : 'Job Description not available.';
  const textPreview = tab === 'resume'
    ? (candidate?.resumeText?.trim() || '')
    : (candidate?.jobDescription?.trim() || '');

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      keepMounted={false}
      sx={{
        zIndex: (theme) => theme.zIndex.modal + 2,
        '& .MuiBackdrop-root': { backgroundColor: 'rgba(15, 23, 42, 0.28)' },
      }}
      slotProps={{
        paper: {
          sx: {
            width: { xs: '100%', sm: 'min(720px, 92vw)', md: 'min(860px, 62vw)' },
            maxWidth: '100%',
            height: '100%',
            borderRadius: { xs: 0, sm: '16px 0 0 16px' },
            boxShadow: '0 18px 48px rgba(15, 23, 42, 0.18)',
            backgroundColor: '#fff',
          },
        },
      }}
    >
      {candidate ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
          <Box sx={{ px: { xs: 2, md: 2.75 }, pt: 2.25, pb: 1.5, borderBottom: '1px solid var(--color-border-subtle)' }}>
            <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1.5 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 800, fontSize: '1.35rem', letterSpacing: '-0.02em', lineHeight: 1.25 }}>
                  Candidate Details
                </Typography>
                <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mt: 0.35 }}>
                  View candidate information and documents.
                </Typography>
              </Box>
              <IconButton
                aria-label="Close candidate details"
                onClick={onClose}
                size="small"
                sx={{
                  border: '1px solid var(--color-border-subtle)',
                  borderRadius: '8px',
                  color: 'var(--color-text-secondary)',
                }}
              >
                <CloseOutlinedIcon fontSize="small" />
              </IconButton>
            </Box>

            <Box
              sx={{
                mt: 2,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                <Avatar
                  sx={{
                    width: 48,
                    height: 48,
                    fontWeight: 700,
                    fontSize: '0.95rem',
                    bgcolor: 'color-mix(in srgb, var(--color-primary) 18%, #fff)',
                    color: 'var(--color-primary)',
                    border: '1px solid color-mix(in srgb, var(--color-primary) 28%, transparent)',
                  }}
                >
                  {getInitials(candidate.name)}
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: '1rem', lineHeight: 1.3 }}>
                    {candidate.name}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
                    {candidate.id}
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mt: 0.2, fontSize: '0.84rem' }}>
                    {candidate.appliedPosition}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6, color: 'var(--color-text-secondary)' }}>
                  <CalendarMonthOutlinedIcon sx={{ fontSize: 16 }} />
                  <Typography variant="caption" sx={{ fontWeight: 600, fontSize: '0.78rem' }}>
                    {interviewLabel}
                  </Typography>
                </Box>
                <StatusBadge status={toTeAdminCandidateStatus(candidate)} />
              </Box>
            </Box>
          </Box>

          <Tabs
            value={tab}
            onChange={(_, value: DocTab) => setTab(value)}
            sx={{
              px: { xs: 2, md: 2.75 },
              minHeight: 44,
              borderBottom: '1px solid var(--color-border-subtle)',
              '& .MuiTab-root': {
                minHeight: 44,
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '0.875rem',
                color: 'var(--color-text-secondary)',
                mr: 1,
              },
              '& .Mui-selected': { color: '#2563EB !important', fontWeight: 700 },
              '& .MuiTabs-indicator': { backgroundColor: '#2563EB', height: 2.5 },
            }}
          >
            <Tab
              value="resume"
              icon={<DescriptionOutlinedIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
              label="Resume"
            />
            <Tab
              value="jd"
              icon={<DescriptionOutlinedIcon sx={{ fontSize: 18 }} />}
              iconPosition="start"
              label="Job Description (JD)"
            />
          </Tabs>

          <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', px: { xs: 2, md: 2.75 }, py: 2, gap: 1.5 }}>
            {activeLoading ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, py: 6, justifyContent: 'center' }}>
                <CircularProgress size={22} />
                <Typography variant="body2" color="text.secondary">Loading document…</Typography>
              </Box>
            ) : activeError ? (
              <Alert severity="error" sx={{ borderRadius: '10px' }}>{activeError}</Alert>
            ) : !activeDoc && !textPreview ? (
              <Alert severity="info" sx={{ borderRadius: '10px' }}>{emptyLabel}</Alert>
            ) : (
              <>
                {activeDoc && (
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1.25,
                      p: 1.25,
                      borderRadius: '10px',
                      border: '1px solid var(--color-border-subtle)',
                      backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 80%, #fff)',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.1, minWidth: 0 }}>
                      <PictureAsPdfOutlinedIcon sx={{ color: '#DC2626', fontSize: 22, flexShrink: 0 }} />
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: '0.86rem', lineHeight: 1.3, overflowWrap: 'anywhere' }}>
                          {activeDoc.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatFileSize(activeDoc.size)}
                        </Typography>
                      </Box>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<DownloadOutlinedIcon />}
                        onClick={() => {
                          if (activeDoc.blob.size > 0) downloadBlob(activeDoc.blob, activeDoc.name);
                          else if (activeDoc.previewUrl) window.open(activeDoc.previewUrl, '_blank', 'noopener,noreferrer');
                        }}
                        sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '8px', height: 32 }}
                      >
                        Download
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<OpenInNewOutlinedIcon />}
                        onClick={() => {
                          if (activeDoc.blob.size > 0) openBlobInNewTab(activeDoc.blob);
                          else if (activeDoc.previewUrl) window.open(activeDoc.previewUrl, '_blank', 'noopener,noreferrer');
                        }}
                        sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '8px', height: 32 }}
                      >
                        Open in New Tab
                      </Button>
                    </Box>
                  </Box>
                )}

                {activeDoc?.canEmbed ? (
                  <Box
                    sx={{
                      flex: 1,
                      minHeight: 360,
                      borderRadius: '10px',
                      overflow: 'hidden',
                      border: '1px solid var(--color-border-subtle)',
                      backgroundColor: '#525659',
                    }}
                  >
                    <Box
                      component="iframe"
                      title={`${tab === 'resume' ? 'Resume' : 'Job Description'} preview`}
                      src={`${activeDoc.previewUrl}#toolbar=1&navpanes=0`}
                      sx={{ width: '100%', height: '100%', border: 0, minHeight: 360, bgcolor: '#525659' }}
                    />
                  </Box>
                ) : (
                  <Box
                    sx={{
                      flex: 1,
                      minHeight: 280,
                      overflow: 'auto',
                      borderRadius: '10px',
                      border: '1px solid var(--color-border-subtle)',
                      backgroundColor: '#fff',
                      p: 2,
                    }}
                  >
                    <Typography
                      component="pre"
                      sx={{
                        m: 0,
                        whiteSpace: 'pre-wrap',
                        overflowWrap: 'anywhere',
                        fontFamily: 'inherit',
                        fontSize: '0.875rem',
                        lineHeight: 1.6,
                        color: 'var(--color-text-primary)',
                      }}
                    >
                      {textPreview || emptyLabel}
                    </Typography>
                  </Box>
                )}
              </>
            )}
          </Box>
        </Box>
      ) : (
        <Box sx={{ p: 3 }}>
          <Alert severity="info" sx={{ borderRadius: '10px' }}>
            Candidate details are unavailable.
          </Alert>
        </Box>
      )}
    </Drawer>
  );
};
