import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  IconButton,
  MenuItem,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useLocation as useRouterLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { ExportMenu } from '../../components/ExportMenu';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { FileUploadField } from '../../components/FileUploadField';
import { candidatesApi, clientsApi } from '../../services/apiClient';
import { CandidateDto, ClientDto, MarketType, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { exportRows } from '../../utils/exportData';
import { getCandidateJobDescription, saveCandidateJobDescription } from './candidateDocumentStorage';

interface ExtractedCandidateDetails {
  name?: string;
  email?: string;
  phone?: string;
  experienceYears?: number;
  currentCompany?: string;
  location?: string;
  primarySkills?: string[];
}

interface ExtractedJobDetails {
  title?: string;
  experienceYears?: number;
  primarySkills?: string[];
  secondarySkills?: string[];
  location?: string;
  description?: string;
}

interface JobDescriptionPreview {
  title: string;
  experienceYears: string;
  primarySkills: string;
  secondarySkills: string;
  location: string;
}

interface CandidateListViewState {
  clientFilter: string;
  statusFilter: string;
  appliedFromDate: string;
  appliedToDate: string;
  searchQuery: string;
}

interface CandidatesPageNavigationState {
  editCandidate?: CandidateDto;
  candidateListState?: CandidateListViewState;
}

type ExtractionState = 'idle' | 'processing' | 'success';

const simulateResumeExtraction = async (_file: File): Promise<ExtractedCandidateDetails> => {
  await new Promise((resolve) => window.setTimeout(resolve, 900));
  return {
    name: 'Aarav Kulkarni',
    email: 'aarav.kulkarni@example.com',
    phone: '+91 98100 00000',
    experienceYears: 7,
    currentCompany: 'GridPulse Labs',
    location: 'Bengaluru, India',
    primarySkills: ['Java', 'Spring Boot', 'Kafka', 'PostgreSQL'],
  };
};

const simulateJobDescriptionExtraction = async (_file: File): Promise<ExtractedJobDetails> => {
  await new Promise((resolve) => window.setTimeout(resolve, 1100));
  return {
    title: 'Senior Backend Engineer',
    experienceYears: 5,
    primarySkills: ['Java', 'Spring Boot', 'Microservices'],
    secondarySkills: ['Kafka', 'PostgreSQL', 'Docker'],
    location: 'Bengaluru, India',
    description: 'We are seeking a Senior Backend Engineer with 5+ years of experience building scalable services using Java, Spring Boot, and microservice architectures. Experience with Kafka, PostgreSQL, and Docker is preferred. This role is based in Bengaluru.',
  };
};

const departmentOptions = [
  'Backend Engineering',
  'Frontend & Design Systems',
  'Cloud Infrastructure',
  'Quality & Security',
  'Data & Analytics',
];

const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

const emptyJobDetails = (): JobDescriptionPreview => ({
  title: '',
  experienceYears: '',
  primarySkills: '',
  secondarySkills: '',
  location: '',
});

const validateDocument = (file: File): string | null => {
  const extension = file.name.toLowerCase().split('.').pop();
  if (extension !== 'pdf' && extension !== 'docx') {
    return 'Unsupported file format. Please choose a PDF or DOCX file.';
  }
  if (!file.size) {
    return 'The selected document is empty. Please choose a non-empty PDF or DOCX file.';
  }
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return 'File is larger than 10 MB. Please choose a smaller document.';
  }
  return null;
};

interface DocumentUploadSectionProps {
  title: string;
  documentName: string;
  file: File | null;
  error: string;
  extractionState: ExtractionState;
  successMessage?: string;
  onFileSelected: (file: File) => void;
  onRemove: () => void;
}

const DocumentUploadSection: React.FC<DocumentUploadSectionProps> = ({
  title,
  documentName,
  file,
  error,
  extractionState,
  successMessage,
  onFileSelected,
  onRemove,
}) => {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = (selectedFile?: File) => {
    if (selectedFile) onFileSelected(selectedFile);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{title}</Typography>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        hidden
        onChange={(event) => {
          handleFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {file ? (
        <Box sx={{ p: 1.5, border: '1px solid var(--color-border)', borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
              <DescriptionOutlinedIcon sx={{ color: 'var(--color-primary)', flexShrink: 0 }} />
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{file.name}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {(file.size / (1024 * 1024)).toFixed(2)} MB · {file.name.split('.').pop()?.toUpperCase()}
                </Typography>
              </Box>
            </Box>
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              <Button type="button" size="small" startIcon={<AutorenewIcon />} onClick={() => inputRef.current?.click()}>
                Replace
              </Button>
              <Button type="button" size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={onRemove}>
                Remove
              </Button>
            </Box>
          </Box>
        </Box>
      ) : (
        <Box
          onDragOver={(event: React.DragEvent<HTMLDivElement>) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event: React.DragEvent<HTMLDivElement>) => {
            event.preventDefault();
            setIsDragging(false);
            handleFile(event.dataTransfer.files[0]);
          }}
          onClick={() => inputRef.current?.click()}
          sx={{
            p: { xs: 2, sm: 2.5 },
            minHeight: 112,
            border: `1.5px dashed ${isDragging ? 'var(--color-primary)' : 'var(--color-secondary)'}`,
            borderRadius: '8px',
            backgroundColor: isDragging ? 'var(--color-primary-soft-bg)' : 'var(--color-bg-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            cursor: 'pointer',
            '&:hover': { backgroundColor: 'var(--color-bg-hover)', borderColor: 'var(--color-primary)' },
          }}
          role="button"
          tabIndex={0}
          aria-label={`Upload ${documentName}`}
          onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <CloudUploadOutlinedIcon sx={{ color: 'var(--color-primary)', fontSize: 32 }} />
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>Drag and drop your {documentName} here</Typography>
              <Typography variant="caption" color="text.secondary">PDF or DOCX · Maximum file size 10 MB</Typography>
            </Box>
          </Box>
          <Button type="button" variant="outlined" size="small" onClick={(event) => {
            event.stopPropagation();
            inputRef.current?.click();
          }}>
            Browse
          </Button>
        </Box>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {extractionState === 'processing' && (
        <Alert severity="info" icon={<CircularProgress size={18} />}>
          {documentName === 'resume'
            ? 'Resume uploaded successfully. Extracting candidate details...'
            : 'JD uploaded successfully. Extracting job requirements...'}
        </Alert>
      )}
      {extractionState === 'success' && successMessage && <Alert severity="success">{successMessage}</Alert>}
    </Box>
  );
};

export const CandidatesPage: React.FC = () => {
  const { currentUser, hasPermission } = useAuth();
  const navigate = useNavigate();
  const routerLocation = useRouterLocation();
  const isAdmin = currentUser?.role === UserRole.MAIN_ADMIN || currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const canEditCandidates = currentUser?.role !== UserRole.EVALUATOR_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  const routeState = routerLocation.state as CandidatesPageNavigationState | null;
  const recruiterListState = isRecruiter ? routeState?.candidateListState : undefined;
  const { showToast } = useToast();
  const canRegisterCandidates = currentUser?.role !== UserRole.MAIN_ADMIN && (hasPermission('Candidates', 'create') || hasPermission('Evaluations', 'create'));
  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [clientFilter, setClientFilter] = useState(recruiterListState?.clientFilter || 'All');
  const [statusFilter, setStatusFilter] = useState(recruiterListState?.statusFilter || 'All');
  const [appliedFromDate, setAppliedFromDate] = useState(recruiterListState?.appliedFromDate || '');
  const [appliedToDate, setAppliedToDate] = useState(recruiterListState?.appliedToDate || '');
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [candidateSearch, setCandidateSearch] = useState(recruiterListState?.searchQuery || '');
  const [visibleCandidates, setVisibleCandidates] = useState<CandidateDto[]>([]);

  // Add / Edit Candidate Dialog
  const [formOpen, setFormOpen] = useState(false);
  const [resumePreview, setResumePreview] = useState<CandidateDto | null>(null);
  const [jdPreview, setJdPreview] = useState<CandidateDto | null>(null);
  const [editing, setEditing] = useState<CandidateDto | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [appliedPosition, setAppliedPosition] = useState('');
  const [clientId, setClientId] = useState('');
  const [primarySkillsText, setPrimarySkillsText] = useState('');
  const [secondarySkillsText, setSecondarySkillsText] = useState('');
  const [requiredExperienceYears, setRequiredExperienceYears] = useState('');
  const [currentCompany, setCurrentCompany] = useState('');
  const [department, setDepartment] = useState('');
  const [location, setLocation] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [resumeName, setResumeName] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [market, setMarket] = useState<MarketType>('Domestic');
  const [resumeError, setResumeError] = useState('');
  const [extractionState, setExtractionState] = useState<'idle' | 'processing' | 'success'>('idle');
  const [extractedFields, setExtractedFields] = useState<string[]>([]);
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [jdError, setJdError] = useState('');
  const [existingJdName, setExistingJdName] = useState('');
  const [existingJdLoading, setExistingJdLoading] = useState(false);
  const [jdExtractionState, setJdExtractionState] = useState<ExtractionState>('idle');
  const [jdDetails, setJdDetails] = useState<JobDescriptionPreview>(emptyJobDetails);
  const [extractedJdFields, setExtractedJdFields] = useState<string[]>([]);
  const [formError, setFormError] = useState('');
  const extractionRun = React.useRef(0);
  const jdExtractionRun = React.useRef(0);
  const [holdCandidate, setHoldCandidate] = useState<CandidateDto | null>(null);
  const [holdReason, setHoldReason] = useState('');

  const handleHold = async () => {
    if (!holdCandidate || !holdReason.trim()) {
      showToast('A submission hold reason is required', 'error');
      return;
    }
    try {
      await candidatesApi.holdSubmission(holdCandidate.id, holdReason.trim());
      showToast(`Submission held for ${holdCandidate.name}`, 'success');
      setHoldCandidate(null);
      setHoldReason('');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to hold submission', 'error');
    }
  };

  const handleRelease = async (candidate: CandidateDto) => {
    try {
      await candidatesApi.releaseSubmission(candidate.id);
      showToast(`Submission released for ${candidate.name}`, 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to release submission', 'error');
    }
  };

  const loadData = useCallback(async () => {
    try {
      const [cRes, clRes] = await Promise.all([candidatesApi.list(), clientsApi.list()]);
      setCandidates(cRes.candidates);
      setClients(clRes.clients);
      if (!clientId && clRes.clients.length > 0) {
        setClientId(clRes.clients[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load candidates', 'error');
    }
  }, [clientId, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (clientFilter !== 'All' && c.clientId !== clientFilter) return false;
      if (!isAdmin && statusFilter !== 'All' && c.evaluationStatus !== statusFilter) return false;
      if (!isAdmin && appliedFromDate && c.createdDate.slice(0, 10) < appliedFromDate) return false;
      if (!isAdmin && appliedToDate && c.createdDate.slice(0, 10) > appliedToDate) return false;
      return true;
    });
  }, [candidates, clientFilter, isAdmin, statusFilter, appliedFromDate, appliedToDate]);

  const openAddDialog = () => {
    extractionRun.current += 1;
    jdExtractionRun.current += 1;
    if (!canRegisterCandidates) return;
    setEditing(null);
    setName('');
    setEmail('');
    setPhone('');
    setAppliedPosition('');
    setClientId(clients.find((c) => c.active)?.id || clients[0]?.id || '');
    setPrimarySkillsText('');
    setSecondarySkillsText('');
    setRequiredExperienceYears('');
    setCurrentCompany('');
    setDepartment('');
    setLocation('');
    setJobDescription('');
    setResumeName('');
    setResumeFile(null);
    setMarket('Domestic');
    setResumeError('');
    setExtractionState('idle');
    setExtractedFields([]);
    setJdFile(null);
    setJdError('');
    setExistingJdName('');
    setExistingJdLoading(false);
    setJdExtractionState('idle');
    setJdDetails(emptyJobDetails());
    setExtractedJdFields([]);
    setFormError('');
    setFormOpen(true);
  };

  const openEditDialog = (c: CandidateDto) => {
    if (!canEditCandidates) return;
    extractionRun.current += 1;
    jdExtractionRun.current += 1;
    setEditing(c);
    setName(c.name);
    setEmail(c.email);
    setPhone(c.phone);
    setAppliedPosition(c.appliedPosition);
    setClientId(c.clientId);
    setPrimarySkillsText(c.primarySkills.join(', '));
    setSecondarySkillsText(c.secondarySkills.join(', '));
    setRequiredExperienceYears(String(c.requiredExperienceYears));
    setCurrentCompany(c.currentCompany || '');
    setDepartment(c.department || '');
    setLocation(c.location || '');
    setJobDescription(c.jobDescription || '');
    setResumeName(c.resumeName || '');
    setResumeFile(null);
    setMarket(c.market);
    setResumeError('');
    setExtractionState('idle');
    setExtractedFields([]);
    setJdFile(null);
    setJdError('');
    setExistingJdName('');
    setJdExtractionState('idle');
    setJdDetails(emptyJobDetails());
    setExtractedJdFields([]);
    setFormError('');
    setFormOpen(true);
  };

  useEffect(() => {
    if (!formOpen || !editing) return undefined;
    let active = true;
    setExistingJdLoading(true);
    getCandidateJobDescription(editing.id)
      .then((document) => {
        if (active) setExistingJdName(document?.name || '');
      })
      .catch((error: unknown) => {
        if (active) {
          setJdError(error instanceof Error ? error.message : 'Unable to load the current JD filename.');
        }
      })
      .finally(() => {
        if (active) setExistingJdLoading(false);
      });
    return () => {
      active = false;
    };
  }, [editing, formOpen]);

  useEffect(() => {
    if (!routeState?.editCandidate) return;
    openEditDialog(routeState.editCandidate);
    navigate('/candidates', { replace: true, state: null });
  }, [navigate, routerLocation.state]);

  const downloadResume = async (candidate: CandidateDto) => {
    try {
      const file = await candidatesApi.resume(candidate.id, candidate.resumeName);
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName || candidate.resumeName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to download resume.', 'error');
    }
  };

  const downloadJobDescription = async (candidate: CandidateDto) => {
    try {
      const document = await getCandidateJobDescription(candidate.id);
      if (!document) {
        setJdPreview(candidate);
        return;
      }
      const url = URL.createObjectURL(document.blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = document.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to download the JD document.', 'error');
    }
  };

  const populateFromResume = async (file: File) => {
    const validationError = validateDocument(file);
    if (validationError) {
      setResumeError(validationError);
      return;
    }

    const run = ++extractionRun.current;
    setResumeError('');
    setResumeFile(file);
    setResumeName(file.name);
    if (extractedFields.includes('name')) setName('');
    if (extractedFields.includes('email')) setEmail('');
    if (extractedFields.includes('phone')) setPhone('');
    if (extractedFields.includes('experience')) setRequiredExperienceYears('');
    if (extractedFields.includes('company')) setCurrentCompany('');
    if (extractedFields.includes('location')) setLocation('');
    if (extractedFields.includes('skills')) setPrimarySkillsText('');
    setExtractedFields([]);
    setExtractionState('processing');

    try {
      const details = await simulateResumeExtraction(file);
      if (run !== extractionRun.current) return;

      const populated: string[] = [];
      if (details.name) { setName(details.name); populated.push('name'); }
      if (details.email) { setEmail(details.email); populated.push('email'); }
      if (details.phone) { setPhone(details.phone); populated.push('phone'); }
      if (details.experienceYears !== undefined) {
        setRequiredExperienceYears(String(details.experienceYears));
        populated.push('experience');
      }
      if (details.currentCompany) { setCurrentCompany(details.currentCompany); populated.push('company'); }
      if (details.location) { setLocation(details.location); populated.push('location'); }
      if (details.primarySkills?.length) {
        setPrimarySkillsText(details.primarySkills.join(', '));
        populated.push('skills');
      }
      setExtractedFields(populated);
      setExtractionState('success');
    } catch (err) {
      if (run === extractionRun.current) {
        setExtractionState('idle');
        setResumeError(err instanceof Error ? err.message : 'Unable to simulate resume extraction.');
      }
    }
  };

  const removeResume = () => {
    extractionRun.current += 1;
    setResumeFile(null);
    setResumeName('');
    setResumeError('');
    setExtractionState('idle');
    setExtractedFields([]);
  };

  const populateFromJobDescription = async (file: File) => {
    const validationError = validateDocument(file);
    if (validationError) {
      setJdError(validationError);
      return;
    }

    const run = ++jdExtractionRun.current;
    setJdError('');
    setJdFile(file);
    setJdDetails(emptyJobDetails());
    setExtractedJdFields([]);
    setJobDescription('');
    setJdExtractionState('processing');

    try {
      const details = await simulateJobDescriptionExtraction(file);
      if (run !== jdExtractionRun.current) return;

      const preview = emptyJobDetails();
      const populated: string[] = [];
      if (details.title) { preview.title = details.title; populated.push('title'); }
      if (details.experienceYears !== undefined) {
        preview.experienceYears = String(details.experienceYears);
        populated.push('experienceYears');
      }
      if (details.primarySkills?.length) {
        preview.primarySkills = details.primarySkills.join(', ');
        populated.push('primarySkills');
      }
      if (details.secondarySkills?.length) {
        preview.secondarySkills = details.secondarySkills.join(', ');
        populated.push('secondarySkills');
      }
      if (details.location) { preview.location = details.location; populated.push('location'); }
      if (details.description) {
        setJobDescription(details.description);
        populated.push('description');
      }
      setJdDetails(preview);
      setExtractedJdFields(populated);
      setJdExtractionState('success');
    } catch (err) {
      if (run === jdExtractionRun.current) {
        setJdExtractionState('idle');
        setJdError(err instanceof Error ? err.message : 'Unable to simulate JD extraction.');
      }
    }
  };

  const removeJobDescription = () => {
    jdExtractionRun.current += 1;
    setJdFile(null);
    setJdError('');
    setJdExtractionState('idle');
    setJdDetails(emptyJobDetails());
    setExtractedJdFields([]);
  };

  const isExtracted = (field: string) => !editing && extractedFields.includes(field);
  const extractedFieldSx = (field: string) => isExtracted(field)
    ? {
        '& .MuiOutlinedInput-notchedOutline': { borderColor: 'var(--color-success-border)' },
        '& .MuiInputLabel-root': { color: 'var(--color-success-text)' },
      }
    : undefined;
  const jdExtractedFieldSx = (field: string) => !editing && extractedJdFields.includes(field)
    ? {
        '& .MuiOutlinedInput-notchedOutline': { borderColor: 'var(--color-success-border)' },
        '& .MuiInputLabel-root': { color: 'var(--color-success-text)' },
      }
    : undefined;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (extractionState === 'processing' || jdExtractionState === 'processing') {
      setFormError('Please wait for document extraction to finish before creating the candidate.');
      return;
    }
    const primarySkills = primarySkillsText.split(',').map((s) => s.trim()).filter(Boolean);
    const secondarySkills = secondarySkillsText.split(',').map((s) => s.trim()).filter(Boolean);

    if (!name.trim() || !email.includes('@') || !appliedPosition.trim() || primarySkills.length === 0) {
      setFormError('Candidate name, valid email, position, and at least one primary skill are required.');
      return;
    }

    try {
      const resumeBase64 = resumeFile
        ? await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(',')[1]);
            reader.onerror = () => reject(new Error('Unable to read resume file.'));
            reader.readAsDataURL(resumeFile);
          })
        : undefined;

      if (editing) {
        await candidatesApi.update(editing.id, {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          appliedPosition: appliedPosition.trim(),
          clientId,
          requiredExperienceYears: Number(requiredExperienceYears),
          currentCompany,
          department,
          location: location.trim(),
          jobDescription,
          resumeBase64,
          resumeName,
          primarySkills,
          secondarySkills,
        });
        if (jdFile) {
          try {
            await saveCandidateJobDescription(editing.id, jdFile);
          } catch (error) {
            setFormError(
              `Candidate details were updated, but the JD document could not be saved. The existing JD remains unchanged. ${
                error instanceof Error ? error.message : 'Unknown storage error.'
              }`
            );
            return;
          }
        }
        showToast(`Updated candidate ${name.trim()}`, 'success');
      } else {
        const created = await candidatesApi.create({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          appliedPosition: appliedPosition.trim(),
          clientId,
          department,
          requiredExperienceYears: Number(requiredExperienceYears),
          currentCompany,
          location: location.trim(),
          jobDescription,
          resumeBase64,
          resumeName,
          primarySkills,
          secondarySkills,
          createInterviewRequest: false,
        });
        showToast(`Registered ${created.candidate.name}`, 'success');
        if (jdFile) {
          try {
            await saveCandidateJobDescription(created.candidate.id, jdFile);
          } catch (error) {
            showToast(
              `Candidate registered, but the JD document could not be stored in this browser: ${
                error instanceof Error ? error.message : 'Unknown storage error.'
              }`,
              'error'
            );
          }
        }
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save candidate.');
    }
  };

  const openCandidateProfile = (candidate: CandidateDto) => {
    const path = `/candidates/${encodeURIComponent(candidate.id)}/profile`;
    if (!isRecruiter) {
      navigate(path);
      return;
    }

    navigate(path, {
      state: {
        candidateListState: {
          clientFilter,
          statusFilter,
          appliedFromDate,
          appliedToDate,
          searchQuery: candidateSearch,
        },
      },
    });
  };

  const columns: ColumnDef<CandidateDto>[] = [
    {
      id: 'name',
      label: 'Candidate & Position',
      sortable: true,
      sortValue: (r) => r.name,
      minWidth: 195,
      render: (r) => (
        <Box>
          {isAdmin ? (
            <Button
              size="small"
              onClick={() => navigate(`/candidates/${encodeURIComponent(r.id)}/profile`)}
              sx={{ p: 0, minWidth: 0, fontWeight: 700, textTransform: 'none', justifyContent: 'flex-start' }}
            >
              {r.name}
            </Button>
          ) : (
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.name}</Typography>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{r.id} · {r.appliedPosition}</Typography>
          <Typography variant="caption" color="text.secondary">{r.department} · {r.market}</Typography>
        </Box>
      ),
    },
    {
      id: 'client',
      label: 'Client Name',
      sortable: true,
      sortValue: (r) => r.clientName,
      render: (r) => <Typography variant="body2" sx={{ fontWeight: 600 }}><ClientName name={r.clientName} /></Typography>,
    },
    {
      id: 'location',
      label: 'Location',
      render: (r) => <Typography variant="body2">{r.location || '?'}</Typography>,
    },
    {
      id: 'recruiter',
      label: 'Recruiter',
      render: (r) => <Typography variant="body2">{r.recruiterName || '?'}</Typography>,
    },
    {
      id: 'skills',
      label: 'Required Skillsets',
      minWidth: 220,
      render: (r) => (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {r.primarySkills.map((s) => (
            <Chip key={s} size="small" color="primary" label={s} />
          ))}
          {r.secondarySkills.slice(0, 2).map((s) => (
            <Chip key={s} size="small" variant="outlined" label={s} />
          ))}
        </Box>
      ),
    },
    {
      id: 'candidateExperience',
      label: 'Candidate Experience',
      render: (r) => (
        <Typography variant="body2" className="tabular-nums">
          {Number.isFinite(r.requiredExperienceYears) ? `${r.requiredExperienceYears} yrs` : 'Not provided'}
        </Typography>
      ),
    },
    {
      id: 'exp',
      label: 'Req. Exp & Duration',
      render: (r) => (
        <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 600 }}>
          {r.requiredExperienceYears} yrs · {r.interviewDurationMins}m
        </Typography>
      ),
    },
    {
      id: 'resume',
      label: 'Resume',
      render: (r) => (
        r.resumeName ? (
          <Button
            size="small"
            onClick={() => {
              if (r.hasResumeFile) {
                void downloadResume(r);
              } else if (r.resumeUrl) {
                window.open(r.resumeUrl, '_blank', 'noopener,noreferrer');
              } else {
                setResumePreview(r);
              }
            }}
            sx={{
              p: 0,
              textAlign: 'left',
              textDecoration: 'underline',
              overflowWrap: 'anywhere',
            }}
          >
            {r.resumeName}
          </Button>
        ) : (
          <Typography variant="caption" color="text.secondary">
            Resume: Not uploaded
          </Typography>
        )
      ),
    },
    {
      id: 'jd',
      label: 'Job Description (JD)',
      minWidth: 130,
      render: (r) => (
        <Button size="small" variant="outlined" onClick={() => isRecruiter ? void downloadJobDescription(r) : setJdPreview(r)}>
          {isRecruiter ? 'Download JD' : 'View JD'}
        </Button>
      ),
    },
    {
      id: 'requestedSchedule',
      label: 'Requested Date & Time',
      render: (r) => (
        <Typography variant="caption" color="text.secondary">
          {r.scheduledStart ? formatDateTime(r.scheduledStart, r.market === 'US' ? 'America/New_York' : r.market === 'UK' ? 'Europe/London' : 'Asia/Kolkata') : 'Date/Time Not Set'}
        </Typography>
      ),
    },
    {
      id: 'evaluator',
      label: 'Assigned Evaluator',
      render: (r) => (
        <Typography variant="body2" sx={{ fontWeight: r.assignedEvaluatorName ? 600 : 400, color: r.assignedEvaluatorName ? 'var(--color-text-primary)' : 'var(--color-text-secondary)' }}>
          {r.assignedEvaluatorName || 'Unassigned'}
        </Typography>
      ),
    },
    {
      id: 'status',
      label: 'Interview Status',
      render: (r) => (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          <StatusBadge status={r.evaluationStatus} />
          {r.submissionHeld && (
            <Chip size="small" color="error" label={`Submission Held · ${r.heldByName || 'Admin'}`} />
          )}
        </Box>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.75 }} onClick={(e) => e.stopPropagation()}>
          {(hasPermission('Candidates', 'edit') || currentUser?.role === UserRole.EVALUATOR_ADMIN) && (
            <Tooltip title="View candidate profile">
              <IconButton
                size="small"
                aria-label={`View profile for ${r.name}`}
                onClick={() => openCandidateProfile(r)}
              >
                <VisibilityOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {canEditCandidates && (
            <Tooltip title="Edit candidate">
              <IconButton size="small" onClick={() => openEditDialog(r)}>
                <EditOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {currentUser?.role === UserRole.MAIN_ADMIN && r.interviewId && ['Evaluation Requested', 'Pending Assignment', 'Assigned', 'Scheduled'].includes(r.evaluationStatus) && (
            <Button size="small" variant="contained" startIcon={<AutoAwesomeOutlinedIcon fontSize="small" />} onClick={() => navigate(`/matching?candidateId=${encodeURIComponent(r.id)}`)}>
              Match
            </Button>
          )}
          {(currentUser?.role === UserRole.EVALUATOR_ADMIN || (!isAdmin && !isRecruiter)) && (
            <>
              {r.submissionHeld ? (
                <Button
                  size="small"
                  variant="outlined"
                  color="success"
                  onClick={() => void handleRelease(r)}
                >
                  Release Hold
                </Button>
              ) : (
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  onClick={() => {
                    setHoldReason(r.holdReason || '');
                    setHoldCandidate(r);
                  }}
                >
                  Hold Submission
                </Button>
              )}

              <Button
                size="small"
                variant="contained"
                startIcon={<AutoAwesomeOutlinedIcon fontSize="small" />}
                onClick={() => navigate(`/matching?candidateId=${encodeURIComponent(r.id)}`)}
              >
                Match
              </Button>
            </>
          )}
        </Box>
      ),
    },
  ];

  const visibleColumns = columns
    .filter(({ id }) => isRecruiter
      ? ['name', 'client', 'candidateExperience', 'resume', 'jd', 'requestedSchedule', 'evaluator', 'status', 'actions'].includes(id)
      : isAdmin
        ? id !== 'evaluator' && id !== 'candidateExperience'
        : id !== 'location' && id !== 'recruiter' && id !== 'jd' && id !== 'candidateExperience')
    .filter(({ id }) => currentUser?.role !== UserRole.MAIN_ADMIN || id !== 'actions')
    .map((column) => isRecruiter && column.id === 'jd' ? { ...column, label: 'JD' } : column);

  const handleExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows(
        'Technical Evaluator Admin Candidates',
        visibleCandidates.map((candidate) => ({
          'Candidate ID': candidate.id,
          Candidate: candidate.name,
          Email: candidate.email,
          Phone: candidate.phone,
          Position: candidate.appliedPosition,
          Client: candidate.clientName,
          Department: candidate.department,
          Location: candidate.location,
          Recruiter: candidate.recruiterName,
          'Primary Skills': candidate.primarySkills,
          'Secondary Skills': candidate.secondarySkills,
          'Required Experience (Years)': candidate.requiredExperienceYears,
          'Interview Duration (Minutes)': candidate.interviewDurationMins,
          Status: candidate.evaluationStatus,
          'Created Date': candidate.createdDate,
        })),
        format
      );
      showToast(`Exported ${visibleCandidates.length} filtered candidates`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Candidate export failed', 'error');
    }
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {isRecruiter ? 'Candidate Management' : 'Candidate & Technical Requirement Management'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {isRecruiter
              ? 'Register candidates, upload resumes and job descriptions, and submit technical evaluation requests.'
              : isAdmin
                ? 'Review candidate details submitted by recruiters'
                : 'Register candidates, analyze required skills, and launch evaluator matching'}
          </Typography>
        </Box>

<Box sx={{ display: 'flex', gap: 1 }}>
  {currentUser?.role === UserRole.EVALUATOR_ADMIN && (
    <ExportMenu onExport={handleExport} disabled={visibleCandidates.length === 0} />
  )}
  {canRegisterCandidates && currentUser?.role !== UserRole.MAIN_ADMIN && (
    <Button variant="contained" startIcon={<AddIcon />} onClick={openAddDialog}>
      Add Candidate
    </Button>
  )}
</Box>
</Box>

<DataTable
  rows={filteredCandidates}
  columns={visibleColumns}
  getRowId={(r) => r.id}
  searchPlaceholder="Search candidate, client, position, or skillset..."
  searchFilter={(r, q) =>
    r.name.toLowerCase().includes(q) ||
    r.clientName.toLowerCase().includes(q) ||
    r.appliedPosition.toLowerCase().includes(q) ||
    (isAdmin && [r.location, r.recruiterName, r.jobDescription, r.resumeName].some((value) => value?.toLowerCase().includes(q))) ||
    [...r.primarySkills, ...r.secondarySkills].some((s) => s.toLowerCase().includes(q))
  }
  onFilteredRowsChange={currentUser?.role === UserRole.EVALUATOR_ADMIN ? setVisibleCandidates : undefined}
  searchResetKey={isRecruiter ? searchResetKey : undefined}
  searchQuery={isRecruiter ? candidateSearch : undefined}
  onSearchQueryChange={isRecruiter ? setCandidateSearch : undefined}
  toolbarExtras={
    <Box sx={{ display: 'flex', gap: 1.25 }}>
      <TextField select size="small" label="Client" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} sx={{ minWidth: 180 }}>
        <MenuItem value="All">All Clients</MenuItem>
        {clients.map((cl) => (
          <MenuItem key={cl.id} value={cl.id}><ClientName name={cl.name} /></MenuItem>
        ))}
      </TextField>

      {!isAdmin && (
        <TextField select size="small" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 170 }}>
          {['All', 'Evaluation Requested', 'Pending Assignment', 'Scheduled', 'In Progress', 'Completed', 'Cancelled'].map((st) => (
            <MenuItem key={st} value={st}>{st}</MenuItem>
          ))}
        </TextField>
      )}
      {!isAdmin && (
        <DateRangeFilter
          label={isRecruiter ? '' : 'Registration Date'}
          autoApply={isRecruiter}
          appliedFrom={appliedFromDate}
          appliedTo={appliedToDate}
          clearIcon={isRecruiter ? <AutorenewIcon fontSize="small" /> : undefined}
          clearTooltip={isRecruiter ? 'Clear filters' : undefined}
          onApply={(from, to) => {
            setAppliedFromDate(from);
            setAppliedToDate(to);
          }}
          onClear={() => {
            setAppliedFromDate('');
            setAppliedToDate('');
            if (isRecruiter) {
              setClientFilter('All');
              setStatusFilter('All');
              setCandidateSearch('');
              setSearchResetKey((currentKey) => currentKey + 1);
            }
          }}
        />
      )}
    </Box>
  }
/>

{/* Resume Preview Dialog - Upstream change */}
<Dialog
  open={Boolean(resumePreview)}
  onClose={() => setResumePreview(null)}
  maxWidth="sm"
  fullWidth
  aria-labelledby="resume-preview-title"
>
  <DialogTitle id="resume-preview-title">
    {resumePreview?.resumeName}
  </DialogTitle>
  <DialogContent>
    {resumePreview?.resumeText && (
      <Typography
        variant="body2"
        sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', mb: 2 }}
      >
        {resumePreview.resumeText}
      </Typography>
    )}
    <Typography variant="body2" color="text.secondary">
      The original resume file is unavailable for this record.
    </Typography>
  </DialogContent>
  <DialogActions>
    <Button onClick={() => setResumePreview(null)}>Close</Button>
  </DialogActions>
</Dialog>

<Dialog
  open={Boolean(jdPreview)}
  onClose={() => setJdPreview(null)}
  maxWidth="md"
  fullWidth
  aria-labelledby="jd-preview-title"
>
  <DialogTitle id="jd-preview-title" sx={{ fontWeight: 700 }}>
    Job Description — {jdPreview?.appliedPosition || jdPreview?.name || 'Candidate'}
  </DialogTitle>
  <DialogContent dividers>
    {jdPreview?.jobDescription ? (
      <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.7 }}>
        {jdPreview.jobDescription}
      </Typography>
    ) : (
      <Typography variant="body2" color="text.secondary">
        No job description has been recorded for this candidate.
      </Typography>
    )}
  </DialogContent>
  <DialogActions>
    <Button onClick={() => setJdPreview(null)}>Close</Button>
  </DialogActions>
</Dialog>

{/* Hold Submission Dialog - Stashed change */}
<Dialog
  open={Boolean(holdCandidate)}
  onClose={() => setHoldCandidate(null)}
  maxWidth="xs"
  fullWidth
>
  <DialogTitle sx={{ fontWeight: 700 }}>
    Hold Evaluator Submission
  </DialogTitle>
  <DialogContent sx={{ pt: '12px !important' }}>
    {holdCandidate && (
      <TextField
        label="Restriction Reason"
        value={holdReason}
        onChange={(e) => setHoldReason(e.target.value)}
        multiline
        minRows={3}
        fullWidth
        required
        helperText={`Candidate: ${holdCandidate.name}`}
      />
    )}
  </DialogContent>
  <DialogActions sx={{ px: 3, pb: 2.5 }}>
    <Button onClick={() => setHoldCandidate(null)}>Cancel</Button>
    <Button
      variant="contained"
      color="error"
      onClick={() => void handleHold()}
    >
      Apply Hold
    </Button>
  </DialogActions>
</Dialog>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>{editing ? 'Edit Candidate' : 'Add New Candidate'}</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: '12px !important', maxHeight: '75vh' }}>
            {formError && (
              <Typography variant="caption" color="error" sx={{ fontWeight: 700 }}>
                {formError}
              </Typography>
            )}
            {!editing && (
              <>
                <DocumentUploadSection
                  title="1. Upload Resume"
                  documentName="resume"
                  file={resumeFile}
                  error={resumeError}
                  extractionState={extractionState}
                  successMessage={!isRecruiter ? "Resume details extracted (mock preview). Highlighted candidate fields were populated from the resume and can be edited." : undefined}
                  onFileSelected={(file) => void populateFromResume(file)}
                  onRemove={removeResume}
                />
                <DocumentUploadSection
                  title="2. Upload Job Description (JD)"
                  documentName="job description"
                  file={jdFile}
                  error={jdError}
                  extractionState={jdExtractionState}
                  successMessage={!isRecruiter ? "JD requirements extracted (mock preview). These values remain separate from candidate information." : undefined}
                  onFileSelected={(file) => void populateFromJobDescription(file)}
                  onRemove={removeJobDescription}
                />
                {isRecruiter && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>3. Job Description</Typography>
                    <TextField
                      label="Job Description"
                      multiline
                      minRows={4}
                      value={jobDescription}
                      onChange={(e) => setJobDescription(e.target.value)}
                      sx={jdExtractedFieldSx('description')}
                      helperText="Enter a job description manually or upload a JD above."
                    />
                  </Box>
                )}
                {jdFile && jdExtractionState !== 'processing' && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, p: 1.5, border: '1px solid var(--color-border)', borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Extracted JD Requirements</Typography>
                    {!isRecruiter && (
                      <Alert severity="info">
                        These are job requirements, not candidate details. They will not populate or overwrite candidate fields.
                      </Alert>
                    )}
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                      <TextField
                        label="Job Title"
                        value={jdDetails.title}
                        onChange={(event) => setJdDetails((prev) => ({ ...prev, title: event.target.value }))}
                        sx={jdExtractedFieldSx('title')}
                        helperText={!jdDetails.title ? 'Not found in JD — enter manually' : undefined}
                      />
                      <TextField
                        label="Required Experience (Years)"
                        type="number"
                        value={jdDetails.experienceYears}
                        onChange={(event) => setJdDetails((prev) => ({ ...prev, experienceYears: event.target.value }))}
                        slotProps={{ htmlInput: { min: 0, max: 50, step: 0.5 } }}
                        sx={jdExtractedFieldSx('experienceYears')}
                        helperText={!jdDetails.experienceYears ? 'Not found in JD — enter manually' : undefined}
                      />
                      <TextField
                        label="Primary Technical Skills"
                        value={jdDetails.primarySkills}
                        onChange={(event) => setJdDetails((prev) => ({ ...prev, primarySkills: event.target.value }))}
                        sx={jdExtractedFieldSx('primarySkills')}
                        helperText={!jdDetails.primarySkills ? 'Not found in JD — enter manually' : undefined}
                      />
                      <TextField
                        label="Secondary Technical Skills"
                        value={jdDetails.secondarySkills}
                        onChange={(event) => setJdDetails((prev) => ({ ...prev, secondarySkills: event.target.value }))}
                        sx={jdExtractedFieldSx('secondarySkills')}
                        helperText={!jdDetails.secondarySkills ? 'Not found in JD — enter manually' : undefined}
                      />
                      <TextField
                        label="Job Location"
                        value={jdDetails.location}
                        onChange={(event) => setJdDetails((prev) => ({ ...prev, location: event.target.value }))}
                        sx={jdExtractedFieldSx('location')}
                        helperText={!jdDetails.location ? 'Not found in JD — enter manually' : undefined}
                      />
                    </Box>
                  </Box>
                )}
              </>
            )}

            <Divider />
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{editing ? 'Candidate Information' : isRecruiter ? '4. Candidate Information' : '3. Candidate Information'}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField
                label="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={extractionState === 'processing'}
                required
                sx={extractedFieldSx('name')}
                helperText={extractionState === 'success' && !name ? 'Not found in resume — enter manually' : undefined}
              />
              <TextField
                label="Email Address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={extractionState === 'processing'}
                required
                sx={extractedFieldSx('email')}
                helperText={extractionState === 'success' && !email ? 'Not found in resume — enter manually' : undefined}
              />
              <TextField
                label="Contact Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={extractionState === 'processing'}
                sx={extractedFieldSx('phone')}
                helperText={extractionState === 'success' && !phone ? 'Not found in resume — enter manually' : undefined}
              />
              <TextField
                label="Experience (Years)"
                type="number"
                value={requiredExperienceYears}
                onChange={(e) => setRequiredExperienceYears(e.target.value)}
                disabled={extractionState === 'processing'}
                slotProps={{ htmlInput: { min: 0, max: 50, step: 0.5 } }}
                sx={extractedFieldSx('experience')}
                helperText={extractionState === 'success' && !requiredExperienceYears ? 'Not found in resume — enter manually' : undefined}
              />
              <TextField
                label="Applied Position"
                value={appliedPosition}
                onChange={(e) => setAppliedPosition(e.target.value)}
                disabled={extractionState === 'processing'}
                required
                sx={extractedFieldSx('position')}
                helperText={extractionState === 'success' && !appliedPosition ? 'Not found in resume — enter manually' : undefined}
              />
              {(!isRecruiter || editing) && (
                <TextField
                  label="Current Company"
                  value={currentCompany}
                  onChange={(e) => setCurrentCompany(e.target.value)}
                  disabled={extractionState === 'processing'}
                  sx={extractedFieldSx('company')}
                  helperText={extractionState === 'success' && !currentCompany ? 'Not found in resume — enter manually' : undefined}
                />
              )}
              <TextField select label="Client" value={clientId} onChange={(e) => setClientId(e.target.value)} required>
                {clients.filter((c) => c.active || c.id === clientId).map((cl) => (
                  <MenuItem key={cl.id} value={cl.id}><ClientName name={cl.name} /></MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                disabled={extractionState === 'processing'}
                sx={extractedFieldSx('department')}
                helperText={extractionState === 'success' && !department ? 'Not found in resume — select manually' : undefined}
              >
                <MenuItem value=""><em>Select department</em></MenuItem>
                {departmentOptions.map((option) => <MenuItem key={option} value={option}>{option}</MenuItem>)}
              </TextField>
              <TextField
                label="Location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                disabled={extractionState === 'processing'}
                sx={extractedFieldSx('location')}
                helperText={extractionState === 'success' && !location ? 'Not found in resume — enter manually' : undefined}
              />
            </Box>

            {isAdmin && editing && <TextField label="Recruiter" value={editing.recruiterName || ''} slotProps={{ input: { readOnly: true } }} />}

            <TextField
              label="Technical Skills (comma-separated)"
              value={primarySkillsText}
              onChange={(e) => setPrimarySkillsText(e.target.value)}
              disabled={extractionState === 'processing'}
              required
              sx={extractedFieldSx('skills')}
              helperText={extractionState === 'success' && !primarySkillsText ? 'Not found in resume — enter manually' : undefined}
            />
            <TextField
              label="Secondary Technical Skills (comma-separated)"
              value={secondarySkillsText}
              onChange={(e) => setSecondarySkillsText(e.target.value)}
            />
            {editing && (
              <FileUploadField
                label="Candidate Resume"
                selectedFileName={resumeName}
                onFileSelected={(fileName, file) => {
                  if (!file.size || file.size > MAX_DOCUMENT_SIZE_BYTES || !/\.(pdf|docx?)$/i.test(fileName)) {
                    setFormError('Attach a PDF, DOC, or DOCX resume up to 10 MB.');
                    return;
                  }
                  setFormError('');
                  setResumeName(fileName);
                  setResumeFile(file);
                }}
              />
            )}
            {editing && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Job Description Document</Typography>
                <FileUploadField
                  label="Job Description (PDF or DOCX)"
                  accept=".pdf,.docx"
                  selectedFileName={jdFile?.name || existingJdName}
                  selectedFileMessage={jdFile ? 'Replacement selected' : 'Currently uploaded'}
                  disabled={existingJdLoading}
                  onFileSelected={(_, file) => {
                    const validationError = validateDocument(file);
                    if (validationError) {
                      setJdError(validationError);
                      return;
                    }
                    setJdError('');
                    setFormError('');
                    setJdFile(file);
                  }}
                />
                {existingJdLoading && (
                  <Typography variant="caption" color="text.secondary">Loading current JD filename…</Typography>
                )}
                {jdError && <Alert severity="error">{jdError}</Alert>}
              </Box>
            )}

            {(!isRecruiter || editing) && (
              <TextField
                label="Job Description"
                multiline
                minRows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                sx={jdExtractedFieldSx('description')}
                helperText={jdFile
                  ? 'Mock-extracted from the uploaded JD. Review and edit as needed.'
                  : 'Enter a job description manually or upload a JD above.'}
              />
            )}

          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button
              type="submit"
              variant="contained"
              disabled={!editing && (extractionState === 'processing' || jdExtractionState === 'processing')}
            >
              {editing ? 'Save Changes' : 'Create Candidate'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

