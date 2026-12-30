import React, { useEffect, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Paper,
  Typography,
} from '@mui/material';
import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { SubmittedEvaluationOutputs } from '../../components/SubmittedEvaluationOutputs';
import { candidatesApi } from '../../services/apiClient';
import { CandidateDto, UserRole } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';
import { normalizeWorkArrangement } from '../../utils/jobDescriptionExtraction';
import {
  getCandidateJobDescription,
  prepareCandidateDocument,
  StoredJobDescription,
  ValidatedCandidateDocument,
} from './candidateDocumentStorage';

interface DocumentCardProps {
  title: string;
  downloadLabel: string;
  name?: string;
  fileType?: string;
  fileSize?: string;
  loading?: boolean;
  error?: string;
  missingLabel: string;
  disabled?: boolean;
  onPreview: () => void;
  onDownload: () => void;
  onOpen: () => void;
}

const DocumentCard: React.FC<DocumentCardProps> = ({
  title,
  downloadLabel,
  name,
  fileType,
  fileSize,
  loading = false,
  error,
  missingLabel,
  disabled = false,
  onPreview,
  onDownload,
  onOpen,
}) => (
  <Paper
    variant="outlined"
    sx={{
      p: { xs: 2, sm: 2.5 },
      borderColor: 'var(--color-border)',
      borderRadius: '10px',
      height: '100%',
    }}
  >
    <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>{title}</Typography>
    {loading ? (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 52 }}>
        <CircularProgress size={18} />
        <Typography variant="body2" color="text.secondary">Loading document details…</Typography>
      </Box>
    ) : name ? (
      <>
        <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{name}</Typography>
        <Typography variant="caption" sx={{ display: 'block', color: 'var(--color-text-secondary)', mt: 0.5 }}>
          {[fileType, fileSize].filter(Boolean).join(' · ') || 'File details unavailable'}
        </Typography>
        {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
          <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon />} onClick={onPreview} disabled={disabled}>
            Preview
          </Button>
          <Button size="small" variant="outlined" startIcon={<OpenInNewOutlinedIcon />} onClick={onOpen} disabled={disabled}>
            Open separately
          </Button>
          <Button size="small" variant="contained" startIcon={<DownloadOutlinedIcon />} onClick={onDownload} disabled={disabled}>
            {downloadLabel}
          </Button>
        </Box>
      </>
    ) : (
      <>
        <Typography variant="body2" color="text.secondary" sx={{ minHeight: 52, display: 'flex', alignItems: 'center' }}>
          {missingLabel}
        </Typography>
        {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
      </>
    )}
  </Paper>
);

interface PreviewDocument {
  name: string;
  blob: Blob;
  extractedText: string;
  url: string;
}

interface CandidateListViewState {
  clientFilter: string;
  statusFilter: string;
  appliedFromDate: string;
  appliedToDate: string;
  searchQuery: string;
}

interface CandidateProfileRouteState {
  candidateListState?: CandidateListViewState;
}

const valueOrUnavailable = (value?: string | number | null) =>
  value === undefined || value === null || value === '' ? '—' : String(value);

const getDocumentType = (name: string, contentType: string) =>
  name.match(/\.([^.]+)$/)?.[1]?.toUpperCase() || contentType || 'Unknown file type';

const formatFileSize = (size: number) => {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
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

const openBlobSeparately = (blob: Blob) => {
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export const RecruiterCandidateProfilePage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  const routeState = location.state as CandidateProfileRouteState | null;
  const candidateListState = isRecruiter ? routeState?.candidateListState : undefined;
  const canEditCandidate = currentUser?.role !== 'EVALUATOR_ADMIN';
  const [candidate, setCandidate] = useState<CandidateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [resumeDocument, setResumeDocument] = useState<ValidatedCandidateDocument | null>(null);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [resumeError, setResumeError] = useState('');
  const [jobDescriptionDocument, setJobDescriptionDocument] = useState<StoredJobDescription | null>(null);
  const [jdLoading, setJdLoading] = useState(false);
  const [jdError, setJdError] = useState('');
  const [previewDocument, setPreviewDocument] = useState<PreviewDocument | null>(null);

  const backToCandidates = () => {
    if (candidateListState) {
      navigate('/candidates', { state: { candidateListState } });
      return;
    }
    navigate('/candidates');
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setCandidate(null);
    const loadCandidate = async () => {
      try {
        let result: CandidateDto;
        if (isRecruiter) {
          const { candidates } = await candidatesApi.list();
          const matchingCandidate = candidates.find((candidate) => candidate.id === id);
          if (!matchingCandidate) throw new Error('Candidate not found.');
          result = matchingCandidate;
        } else {
          const response = await candidatesApi.get(id);
          result = response.candidate;
        }
        if (active) setCandidate(result);
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load candidate profile.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadCandidate();

    return () => {
      active = false;
    };
  }, [id, isRecruiter]);

  useEffect(() => {
    if (!candidate) return undefined;
    let active = true;
    setResumeDocument(null);
    setResumeError('');
    setResumeLoading(candidate.hasResumeFile);
    setJdError('');
    setJdLoading(true);
    setJobDescriptionDocument(null);

    if (candidate.hasResumeFile) {
      candidatesApi.resume(candidate.id, candidate.resumeName)
        .then(async (response) => {
          const fileName = response.fileName || candidate.resumeName;
          const document = await prepareCandidateDocument(response.blob, fileName, response.contentType);
          if (active) setResumeDocument(document);
        })
        .catch((error: unknown) => {
          if (active) setResumeError(error instanceof Error ? error.message : 'Unable to load the resume file.');
        })
        .finally(() => {
          if (active) setResumeLoading(false);
        });
    }

    candidatesApi.jd(candidate.id)
      .then(async (document) => {
        const prepared = await prepareCandidateDocument(document.blob, document.fileName, document.contentType);
        if (active) {
          setJobDescriptionDocument({
            id: `jd-${candidate.id}`,
            candidateId: candidate.id,
            kind: 'jd',
            name: prepared.fileName,
            type: prepared.contentType,
            size: prepared.blob.size,
            blob: prepared.blob,
            uploadedAt: candidate.createdDate || new Date().toISOString(),
          });
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : 'Unable to load the JD document.';
        if (/not found|404/i.test(message)) {
          setJobDescriptionDocument(null);
        } else {
          setJdError(message);
        }
      })
      .finally(() => {
        if (active) setJdLoading(false);
      });

    return () => {
      active = false;
    };
  }, [candidate]);

  useEffect(() => {
    if (!previewDocument) return undefined;
    return () => URL.revokeObjectURL(previewDocument.url);
  }, [previewDocument]);

  const startPreview = (name: string, blob: Blob, extractedText: string) => {
    setPreviewDocument({ name, blob, extractedText, url: URL.createObjectURL(blob) });
  };

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>;
  }

  if (loadError || !candidate) {
    return (
      <PageTransition>
        <Button startIcon={<ArrowBackOutlinedIcon />} onClick={backToCandidates} sx={{ mb: 2 }}>
          Back to Candidates
        </Button>
        <Alert severity="error">{loadError || 'Candidate not found.'}</Alert>
      </PageTransition>
    );
  }

  const resumeName = candidate.hasResumeFile ? candidate.resumeName || 'Candidate resume' : '';
  const resumeType = resumeDocument ? getDocumentType(resumeDocument.name, resumeDocument.contentType) : '';
  const jdName = jobDescriptionDocument?.name || '';
  const jdType = jobDescriptionDocument ? getDocumentType(jdName, jobDescriptionDocument.type) : '';
  const isPdf = (name: string, contentType: string) =>
    contentType.toLowerCase().includes('pdf') || name.toLowerCase().endsWith('.pdf');

  const details: Array<[string, string]> = [
    ['Candidate ID', candidate.id],
    ['Candidate Status', candidate.candidateStatus || 'Active'],
    ['Full Name', candidate.name],
    ['Email Address', candidate.email],
    ['Contact Number', candidate.phone],
    ['Experience', candidate.requiredExperienceYears ? `${candidate.requiredExperienceYears} years` : '—'],
    ['Current Company', valueOrUnavailable(candidate.currentCompany)],
    ['Applied Position', valueOrUnavailable(candidate.appliedPosition)],
    currentUser?.role === UserRole.MAIN_ADMIN ? ['Team', valueOrUnavailable(candidate.team)] : ['Department', valueOrUnavailable(candidate.department)],
    ['Job ID', valueOrUnavailable(candidate.jobId)],
    ['Job Title', valueOrUnavailable(candidate.jobTitle)],
    ['Job Location', valueOrUnavailable(candidate.jobLocation)],
    ['Work Arrangement', valueOrUnavailable(normalizeWorkArrangement(candidate.workingLocationType))],
    ['Job Shift', valueOrUnavailable(candidate.jobShift)],
    ['Shift Start', valueOrUnavailable(candidate.shiftStartTime)],
    ['Shift End', valueOrUnavailable(candidate.shiftEndTime)],
    ['Time Zone', valueOrUnavailable(candidate.timeZone)],
    ['Working Days', valueOrUnavailable(candidate.workingDays)],
    ['Weekly Off', valueOrUnavailable(candidate.weeklyOff)],
    ['Department', valueOrUnavailable(candidate.department)],
    ['Location', valueOrUnavailable(candidate.location)],
    ['Candidate Time Zone', valueOrUnavailable(candidate.candidateTimezone)],
    ['Last Activity', candidate.lastActivityDate ? formatDateTime(candidate.lastActivityDate) : '—'],
    ['Market', valueOrUnavailable(candidate.market)],
    ['Evaluation Request ID', candidate.interviewId || 'No evaluation request'],
    ['Evaluation Request Status', valueOrUnavailable(candidate.evaluationStatus)],
    ['Requested Date & Time', candidate.scheduledStart ? formatDateTime(candidate.scheduledStart, candidate.market === 'US' ? 'America/New_York' : candidate.market === 'UK' ? 'Europe/London' : 'Asia/Kolkata') : 'Date/Time Not Set'],
    ['Recruiter Name', valueOrUnavailable(candidate.recruiterName)],
    ['Registration Date', candidate.createdDate ? formatDateOnly(candidate.createdDate) : '—'],
  ];
  const recruiterHiddenCandidateFields = new Set([
    'Current Company',
    'Job Shift',
    'Shift Start',
    'Shift End',
    'Working Days',
    'Weekly Off',
    'Department',
  ]);
  const visibleDetails = isRecruiter
    ? details.filter(([label]) => !recruiterHiddenCandidateFields.has(label))
    : details;

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2.5 }}>
        <Button startIcon={<ArrowBackOutlinedIcon />} onClick={backToCandidates} sx={{ color: 'var(--color-primary)' }}>
          Back to Candidates
        </Button>
        {canEditCandidate && <Button
          variant="contained"
          startIcon={<EditOutlinedIcon />}
          onClick={() => navigate('/candidates', { state: { editCandidate: candidate, candidateListState } })}
        >
          Edit Candidate
        </Button>}
      </Box>

      <Paper sx={{ p: { xs: 2, sm: 3 }, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          {candidate.name}
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mt: 0.5 }}>
          {candidate.appliedPosition || 'Candidate Profile'} · {candidate.clientName ? <ClientName name={candidate.clientName} /> : 'No client assigned'}
        </Typography>
      </Paper>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2.5, mb: 2.5 }}>
        <Paper sx={{ p: { xs: 2, sm: 2.5 }, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>Candidate Information</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
            {visibleDetails.map(([label, value]) => (
              <Box key={label} sx={{ minWidth: 0 }}>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{label}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{value}</Typography>
              </Box>
            ))}
          </Box>
        </Paper>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Paper sx={{ p: { xs: 2, sm: 2.5 }, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>Client Information</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              {[
                ['Client Name', candidate.clientName],
                ['Associated Job Requirement', candidate.appliedPosition],
                currentUser?.role === UserRole.MAIN_ADMIN ? ['Team', candidate.team] : ['Department', candidate.department],
                ['Job ID', candidate.jobId],
                ['Job Title', candidate.jobTitle],
                ['Job Location', candidate.jobLocation],
                ['Work Arrangement', normalizeWorkArrangement(candidate.workingLocationType)],
                ['Job Shift', candidate.jobShift],
                ['Shift Start', candidate.shiftStartTime],
                ['Shift End', candidate.shiftEndTime],
                ['Time Zone', candidate.timeZone],
                ['Working Days', candidate.workingDays],
                ['Weekly Off', candidate.weeklyOff],
                ['Department', candidate.department],
                ['Market', candidate.market],
              ].map(([label, value]) => (
                <Box key={label} sx={{ minWidth: 0 }}>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{label}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                    {label === 'Client Name' ? <ClientName name={String(value || '')} /> : valueOrUnavailable(value)}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Paper>

          <Paper sx={{ p: { xs: 2, sm: 2.5 }, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>Technical Skills</Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Primary Technical Skills</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 0.75, mb: 1.5 }}>
              {candidate.primarySkills.length ? candidate.primarySkills.map((skill) => (
                <Chip key={skill} size="small" color="primary" label={skill} />
              )) : <Typography variant="body2" color="text.secondary">No primary skills listed</Typography>}
            </Box>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Secondary Technical Skills</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 0.75, mb: 1.5 }}>
              {candidate.secondarySkills.length ? candidate.secondarySkills.map((skill) => (
                <Chip key={skill} size="small" variant="outlined" label={skill} />
              )) : <Typography variant="body2" color="text.secondary">No secondary skills listed</Typography>}
            </Box>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Required Experience</Typography>
            <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.25 }}>
              {candidate.requiredExperienceYears ? `${candidate.requiredExperienceYears} years` : 'Not specified'}
            </Typography>
          </Paper>
        </Box>
      </Box>

      <Paper sx={{ p: { xs: 2, sm: 2.5 }, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>Documents</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
          <DocumentCard
            title="Resume"
            downloadLabel="Download Resume"
            name={resumeDocument?.name || resumeName}
            fileType={resumeType}
            fileSize={resumeDocument ? formatFileSize(resumeDocument.blob.size) : undefined}
            loading={resumeLoading}
            error={resumeError}
            missingLabel="Resume not uploaded"
            disabled={!resumeDocument || Boolean(resumeError)}
            onPreview={() => resumeDocument && startPreview(resumeDocument.name, resumeDocument.blob, candidate.resumeText || '')}
            onDownload={() => resumeDocument && downloadBlob(resumeDocument.blob, resumeDocument.name)}
            onOpen={() => resumeDocument && window.open(candidatesApi.resumeUrl(candidate.id), '_blank', 'noopener,noreferrer')}
          />
          <DocumentCard
            title="Job Description (JD) Document"
            downloadLabel="Download JD"
            name={jdName}
            fileType={jdType}
            fileSize={jobDescriptionDocument ? formatFileSize(jobDescriptionDocument.size) : undefined}
            loading={jdLoading}
            error={jdError}
            missingLabel="JD not uploaded"
            disabled={!jobDescriptionDocument}
            onPreview={() => jobDescriptionDocument && startPreview(jdName, jobDescriptionDocument.blob, candidate.jobDescription || '')}
            onDownload={() => jobDescriptionDocument && downloadBlob(jobDescriptionDocument.blob, jdName)}
            onOpen={() => jobDescriptionDocument && openBlobSeparately(jobDescriptionDocument.blob)}
          />
        </Box>
      </Paper>

      <Paper sx={{ p: { xs: 2, sm: 2.5 }, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>Job Description Content</Typography>
        <Divider sx={{ mb: 1.5 }} />
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.75 }}>
          {candidate.jobDescription || 'No job description content available.'}
        </Typography>
      </Paper>

      {!isRecruiter && <SubmittedEvaluationOutputs candidateId={candidate.id} compact />}

      <Dialog open={Boolean(previewDocument)} onClose={() => setPreviewDocument(null)} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ overflowWrap: 'anywhere' }}>{previewDocument?.name}</DialogTitle>
        <DialogContent dividers sx={{ p: { xs: 1, sm: 2 }, minHeight: { xs: 300, md: 500 } }}>
          {previewDocument && isPdf(previewDocument.name, previewDocument.blob.type) ? (
            <Box
              component="iframe"
              title={`Preview of ${previewDocument.name}`}
              src={previewDocument.url}
              sx={{ width: '100%', height: { xs: '60vh', md: '70vh' }, border: 0 }}
            />
          ) : previewDocument?.extractedText ? (
            <>
              <Typography variant="caption" color="text.secondary">Extracted text preview</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', mt: 1 }}>
                {previewDocument.extractedText}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              This document type cannot be previewed in the browser. Use Open separately or Download to view the original file.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreviewDocument(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};
