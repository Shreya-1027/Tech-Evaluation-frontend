import { useAppState } from '../../context/AppStateContext';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Alert,
  Avatar,
  Autocomplete,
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
  Paper,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import { useLocation as useRouterLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { ExportMenu } from '../../components/ExportMenu';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { FileUploadField } from '../../components/FileUploadField';
import { candidatesApi, clientsApi, evaluatorsApi, interviewsApi, jobsApi, matchingApi } from '../../services/apiClient';
import {
  normalizeIndianMobileNumber,
  validateAppliedPosition,
  validateCandidateClient,
  validateCandidateEmail,
  validateCandidateExperience,
  validateCandidateLocation,
  validateCandidateName,
  validateCandidatePhone,
  validateCandidateSkills,
  validateCandidateTimezone,
} from '../../utils/candidateValidation';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import {
  CandidateDto,
  CandidateJobSubmission,
  CandidateReactivationRequest,
  ClientDto,
  EvaluatorProfileDto,
  EvaluatorRecommendationDto,
  InterviewDto,
  JobRecord,
  MarketType,
  UserRole,
} from '../../types';
import { formatDateTime, toTeAdminCandidateStatus } from '../../utils/formatters';
import { exportRows } from '../../utils/exportData';
import { getCandidateJobDescription, saveCandidateJobDescription } from './candidateDocumentStorage';
import { TeAdminCandidateDetailsDrawer } from './TeAdminCandidateDetailsDrawer';
import { TeAdminEvaluatorSwitchDialog } from '../../components/TeAdminEvaluatorSwitchDialog';
import { buildJobDescriptionPdfBytes } from '../../utils/pdfExport';
import { extractJobDetails, normalizeWorkArrangement } from '../../utils/jobDescriptionExtraction';
import { CANDIDATE_TIMEZONES, extractResumeDetails } from '../../utils/resumeExtraction';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

type CandidateRecState = {
  loading: boolean;
  options: EvaluatorRecommendationDto[];
  selectedId: string;
  suggestedId: string;
};

const TE_ADMIN_ASSIGNABLE_STATUSES = ['Evaluation Requested', 'Pending Assignment', 'Draft'] as const;

function evaluatorToSuggestedOption(
  evaluator: EvaluatorProfileDto,
  score = 50
): EvaluatorRecommendationDto {
  const skills = Array.isArray(evaluator.skillsets) ? evaluator.skillsets : [];
  return {
    evaluatorId: evaluator.id,
    evaluatorName: evaluator.name,
    employeeId: evaluator.employeeId || evaluator.id,
    department: evaluator.department || '',
    timezone: evaluator.timezone || 'Asia/Kolkata',
    availabilityStatus: evaluator.availabilityStatus || 'Available',
    overallExperienceYears: evaluator.overallExperienceYears,
    expertiseLevel: evaluator.expertiseLevel,
    totalScore: score,
    skillMatchScore: score,
    experienceScore: score,
    preferenceScore: score,
    availabilityScore: evaluator.availabilityStatus === 'Unavailable' ? 0 : score,
    matchedSkills: skills.slice(0, 2).map((skill, index) => ({
      skillName: String(skill.skillName || ''),
      isPrimary: index === 0,
      evaluatorExperienceYears: skill.experienceYears ?? evaluator.overallExperienceYears ?? 0,
      expertiseLevel: String(skill.expertiseLevel || evaluator.expertiseLevel || 'Intermediate'),
      preferenceRank: index + 1,
    })),
    missingSkills: [],
    nextAvailableSlot: null,
    reason: 'Suggested evaluator option',
    isEligible: evaluator.profileStatus !== 'Inactive' && evaluator.active !== false,
    disqualifierReason: null,
  };
}

/** Keep matching results, then pad from the live evaluator pool when needed. */
function ensureSuggestedEvaluatorOptions(
  recommendations: EvaluatorRecommendationDto[],
  evaluators: EvaluatorProfileDto[],
  minCount = 5
): EvaluatorRecommendationDto[] {
  const seen = new Set(recommendations.map((row) => row.evaluatorId));
  const padded = [...recommendations];
  const pool = [...evaluators]
    .filter((evaluator) => evaluator.profileStatus !== 'Inactive' && evaluator.active !== false)
    .sort((a, b) => {
      const aAvail = a.availabilityStatus === 'Available' ? 1 : 0;
      const bAvail = b.availabilityStatus === 'Available' ? 1 : 0;
      if (aAvail !== bAvail) return bAvail - aAvail;
      return (b.rating || 0) - (a.rating || 0);
    });

  for (const evaluator of pool) {
    if (padded.length >= minCount) break;
    if (seen.has(evaluator.id)) continue;
    seen.add(evaluator.id);
    padded.push(evaluatorToSuggestedOption(evaluator, Math.max(35, 70 - padded.length * 4)));
  }

  return padded.slice(0, Math.max(minCount, Math.min(padded.length, 8)));
}

function preferByPriorSkillEvaluations(
  recommendations: EvaluatorRecommendationDto[],
  interviews: InterviewDto[],
  primarySkills: string[]
): EvaluatorRecommendationDto[] {
  const primary = primarySkills.map((skill) => skill.toLowerCase()).filter(Boolean);
  const priorCounts = new Map<string, number>();
  interviews.forEach((interview) => {
    if (interview.status !== 'Completed' || !interview.evaluatorId) return;
    const overlap = (interview.requiredSkills || []).some((skill) =>
      primary.includes(String(skill).toLowerCase())
    );
    if (!overlap && primary.length > 0) return;
    if (primary.length === 0) return;
    priorCounts.set(interview.evaluatorId, (priorCounts.get(interview.evaluatorId) || 0) + 1);
  });

  return [...recommendations].sort((a, b) => {
    if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1;
    const aAvailable = a.availabilityStatus === 'Available';
    const bAvailable = b.availabilityStatus === 'Available';
    if (aAvailable !== bAvailable) return aAvailable ? -1 : 1;
    const aPrior = priorCounts.get(a.evaluatorId) || 0;
    const bPrior = priorCounts.get(b.evaluatorId) || 0;
    if (aPrior !== bPrior) return bPrior - aPrior;
    const aSkillExp = a.matchedSkills.reduce((sum, skill) => sum + (skill.evaluatorExperienceYears || 0), 0);
    const bSkillExp = b.matchedSkills.reduce((sum, skill) => sum + (skill.evaluatorExperienceYears || 0), 0);
    if (aSkillExp !== bSkillExp) return bSkillExp - aSkillExp;
    return b.totalScore - a.totalScore;
  });
}

function resolveCandidateSlot(candidate: CandidateDto, recommendation?: EvaluatorRecommendationDto | null): {
  startIso: string;
  endIso: string;
  timezone: string;
  durationMins: number;
} {
  const durationMins = candidate.interviewDurationMins || 60;
  const timezone = recommendation?.timezone || 'Asia/Kolkata';
  if (recommendation?.nextAvailableSlot) {
    const startMs = Date.parse(recommendation.nextAvailableSlot);
    if (Number.isFinite(startMs)) {
      return {
        startIso: new Date(startMs).toISOString(),
        endIso: new Date(startMs + durationMins * 60_000).toISOString(),
        timezone,
        durationMins,
      };
    }
  }
  if (candidate.preferredDate && candidate.preferredTime) {
    const startIso = `${candidate.preferredDate}T${candidate.preferredTime.length === 5 ? `${candidate.preferredTime}:00` : candidate.preferredTime}.000Z`;
    const startMs = Date.parse(startIso);
    if (Number.isFinite(startMs)) {
      return {
        startIso: new Date(startMs).toISOString(),
        endIso: new Date(startMs + durationMins * 60_000).toISOString(),
        timezone,
        durationMins,
      };
    }
  }
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + 1);
  start.setUTCHours(9, 30, 0, 0);
  return {
    startIso: start.toISOString(),
    endIso: new Date(start.getTime() + durationMins * 60_000).toISOString(),
    timezone,
    durationMins,
  };
}

interface ExtractedCandidateDetails {
  name?: string;
  appliedPosition?: string;
  email?: string;
  phone?: string;
  phoneAmbiguous?: boolean;
  experienceYears?: number;
  currentCompany?: string;
  location?: string;
  primarySkills?: string[];
  secondarySkills?: string[];
  suggestedTimezone?: string;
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

const extractDocumentText = async (file: File): Promise<string> => {
  if (/\.pdf$/i.test(file.name)) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
    const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages: string[] = [];
    for (let index = 1; index <= document.numPages; index += 1) {
      const page = await document.getPage(index);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
    }
    return pages.join('\n');
  }
  const mammoth = await import('mammoth/mammoth.browser');
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return result.value;
};

const extractResumeForCandidate = async (file: File): Promise<ExtractedCandidateDetails> => {
  const text = await extractDocumentText(file);
  if (!text.trim()) throw new Error('No readable text was found in the resume.');
  const extracted = extractResumeDetails(text);
  return {
    name: extracted.name,
    appliedPosition: extracted.appliedPosition,
    email: extracted.email,
    phone: extracted.phone,
    phoneAmbiguous: extracted.phoneAmbiguous,
    experienceYears: extracted.experienceYears ?? undefined,
    currentCompany: extracted.currentCompany,
    location: extracted.location,
    primarySkills: extracted.primarySkills,
    secondarySkills: extracted.secondarySkills,
    suggestedTimezone: extracted.suggestedTimezone,
  };
};

const extractJobDescriptionForCandidate = async (file: File): Promise<ExtractedJobDetails> => {
  const text = await extractDocumentText(file);
  if (!text.trim()) throw new Error('No readable text was found in the job description.');
  const details = extractJobDetails(text);
  const compact = details.text;
  const titleMatch = compact.match(/job\s*title\s*[:\-]\s*(.+?)(?=\s+(?:required\s*skills?|experience|location|client)\b|$)/i);
  const skillsMatch = compact.match(/required\s*skills?\s*[:\-]\s*(.+?)(?=\s+(?:experience|location|job\s*title|client)\b|$)/i);
  const locationMatch = compact.match(/(?:job\s*)?location\s*[:\-]\s*([^.]{2,80})/i);
  const years = (details.experience || compact).match(/(\d+(?:\.\d+)?)/);
  const skills = (skillsMatch?.[1] || details.requiredSkills)
    .split(/[,;/]| and /i)
    .map((skill) => skill.trim())
    .filter(Boolean);
  return {
    title: (titleMatch?.[1] || details.jobTitle).trim(),
    experienceYears: years ? Number(years[1]) : undefined,
    primarySkills: skills,
    secondarySkills: [],
    location: (locationMatch?.[1] || details.jobLocation || details.officeLocationName).trim(),
    description: compact,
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
  const { teams } = useAppState();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const isAdmin = currentUser?.role === UserRole.MAIN_ADMIN || currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const canEditCandidates = currentUser?.role !== UserRole.EVALUATOR_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  const routeState = routerLocation.state as CandidatesPageNavigationState | null;
  const recruiterListState = isRecruiter ? routeState?.candidateListState : undefined;
  const { showToast } = useToast();
  // Technical Evaluator Admin must not create candidates; other permitted roles keep create access.
  const canRegisterCandidates =
    currentUser?.role !== UserRole.MAIN_ADMIN
    && currentUser?.role !== UserRole.EVALUATOR_ADMIN
    && (hasPermission('Candidates', 'create') || hasPermission('Evaluations', 'create'));
  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(isMainAdmin);
  const [candidateError, setCandidateError] = useState('');
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [activeJobs, setActiveJobs] = useState<JobRecord[]>([]);
  const [recruiterJobs, setRecruiterJobs] = useState<JobRecord[]>([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [existingCandidate, setExistingCandidate] = useState<CandidateDto | null>(null);
  const [candidateSubmissions, setCandidateSubmissions] = useState<CandidateJobSubmission[]>([]);
  const [reactivationReason, setReactivationReason] = useState('');
  const [reactivationRequest, setReactivationRequest] = useState<CandidateReactivationRequest | null>(null);
  const [clientFilter, setClientFilter] = useState(recruiterListState?.clientFilter || 'All');
  const [statusFilter, setStatusFilter] = useState(recruiterListState?.statusFilter || 'All');
  const [appliedFromDate, setAppliedFromDate] = useState(recruiterListState?.appliedFromDate || '');
  const [appliedToDate, setAppliedToDate] = useState(recruiterListState?.appliedToDate || '');
  const [calendarDate, setCalendarDate] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [candidateSearch, setCandidateSearch] = useState(recruiterListState?.searchQuery || '');
  const [visibleCandidates, setVisibleCandidates] = useState<CandidateDto[]>([]);

  // Add / Edit Candidate Dialog
  const [formOpen, setFormOpen] = useState(false);
  const [resumePreview, setResumePreview] = useState<CandidateDto | null>(null);
  const [resumePreviewUrl, setResumePreviewUrl] = useState('');
  const [resumePreviewHtml, setResumePreviewHtml] = useState('');
  const [resumePreviewError, setResumePreviewError] = useState('');
  const [resumePreviewLoading, setResumePreviewLoading] = useState(false);
  const [updatingCandidateStatusId, setUpdatingCandidateStatusId] = useState('');
  const updatingCandidateStatusIds = React.useRef(new Set<string>());
  const [jdPreview, setJdPreview] = useState<CandidateDto | null>(null);
  const [recruiterJdPreview, setRecruiterJdPreview] = useState<CandidateDto | null>(null);
  const [recruiterJdPreviewUrl, setRecruiterJdPreviewUrl] = useState('');
  const [recruiterJdPreviewHtml, setRecruiterJdPreviewHtml] = useState('');
  const [recruiterJdPreviewText, setRecruiterJdPreviewText] = useState('');
  const [recruiterJdPreviewError, setRecruiterJdPreviewError] = useState('');
  const [recruiterJdPreviewLoading, setRecruiterJdPreviewLoading] = useState(false);
  const [editing, setEditing] = useState<CandidateDto | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneNeedsReview, setPhoneNeedsReview] = useState(false);
  const [candidateTouched, setCandidateTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [appliedPosition, setAppliedPosition] = useState('');
  const [clientId, setClientId] = useState('');
  const [primarySkillsText, setPrimarySkillsText] = useState('');
  const [secondarySkillsText, setSecondarySkillsText] = useState('');
  const [requiredExperienceYears, setRequiredExperienceYears] = useState('');
  const [currentCompany, setCurrentCompany] = useState('');
  const [team, setTeam] = useState('');
  const [department, setDepartment] = useState('');
  const [location, setLocation] = useState('');
  const [candidateTimezone, setCandidateTimezone] = useState('');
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
  const resumePreviewRun = React.useRef(0);
  const [holdCandidate, setHoldCandidate] = useState<CandidateDto | null>(null);
  const [holdReason, setHoldReason] = useState('');
  const [detailsCandidate, setDetailsCandidate] = useState<CandidateDto | null>(null);
  const [interviewHistory, setInterviewHistory] = useState<InterviewDto[]>([]);
  const [evaluatorPool, setEvaluatorPool] = useState<EvaluatorProfileDto[]>([]);
  const [swapRequestsByCandidate, setSwapRequestsByCandidate] = useState<Record<string, Record<string, unknown>>>({});
  const [switchHistory, setSwitchHistory] = useState<Array<Record<string, unknown>>>([]);
  const [selectedSwitchRequest, setSelectedSwitchRequest] = useState<Record<string, unknown> | null>(null);
  const [recByCandidate, setRecByCandidate] = useState<Record<string, CandidateRecState>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);

  const evaluatorChangeRequestLabel = (candidateId: string): string => {
    const request = swapRequestsByCandidate[candidateId];
    if (!request) return 'No Request';
    const status = String(request.status || '');
    if (status === 'Pending Admin Review' || status === 'Pending') return 'Pending';
    if (status === 'Approved') return 'Approved';
    if (status === 'Declined' || status === 'Rejected') return 'Rejected';
    return status || 'No Request';
  };

  const openCandidateDetailsDrawer = (candidate: CandidateDto) => {
    setDetailsCandidate(candidate);
  };

  const canOpenEvaluationAssignment = (candidate: CandidateDto) =>
    !candidate.submissionHeld
    && !Boolean(candidate.assignedEvaluatorId && candidate.assignedEvaluatorName);

  const getCandidateInitials = (fullName: string | null | undefined) =>
    (fullName || '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || '?';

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
    if (isMainAdmin) {
      setLoadingCandidates(true);
      setCandidateError('');
    }
    try {
      const [cRes, clRes, intRes, jobRes, evalRes, swapRes, historyRes] = await Promise.all([
        candidatesApi.list(),
        clientsApi.list().catch(error => {
          if (!isMainAdmin) throw error;
          showToast('Could not load the client filter.', 'error');
          return { clients: [] as ClientDto[] };
        }),
        isEvaluatorAdmin
          ? interviewsApi.list().catch(() => ({ interviews: [] as InterviewDto[] }))
          : Promise.resolve({ interviews: [] as InterviewDto[] }),
        isRecruiter ? jobsApi.list() : Promise.resolve({ jobs: [] as JobRecord[] }),
        isEvaluatorAdmin
          ? evaluatorsApi.list().catch(() => ({ evaluators: [] as EvaluatorProfileDto[] }))
          : Promise.resolve({ evaluators: [] as EvaluatorProfileDto[] }),
        isEvaluatorAdmin
          ? interviewsApi.swapRequests().catch(() => ({ swapRequests: [] as Array<Record<string, unknown>> }))
          : Promise.resolve({ swapRequests: [] as Array<Record<string, unknown>> }),
        isEvaluatorAdmin
          ? evaluatorsApi.switchHistory().catch(() => ({ history: [] as Array<Record<string, unknown>> }))
          : Promise.resolve({ history: [] as Array<Record<string, unknown>> }),
      ]);
      setCandidates(cRes.candidates);
      setClients(clRes.clients);
      if (isEvaluatorAdmin) {
        setInterviewHistory(intRes.interviews || []);
        setEvaluatorPool(evalRes.evaluators || []);
        setSwitchHistory(Array.isArray(historyRes.history) ? historyRes.history : []);
        const latestByCandidate: Record<string, Record<string, unknown>> = {};
        (swapRes.swapRequests || []).forEach((request) => {
          const candidateId = String(request.candidateId || '');
          if (!candidateId) return;
          const previous = latestByCandidate[candidateId];
          const previousTime = previous ? new Date(String(previous.createdAt || 0)).getTime() : 0;
          const nextTime = new Date(String(request.createdAt || 0)).getTime();
          if (!previous || nextTime >= previousTime) {
            latestByCandidate[candidateId] = request;
          }
        });
        setSwapRequestsByCandidate(latestByCandidate);
      }
      const ownedJobs = jobRes.jobs.filter((job) =>
        isRecruiter && (!currentUser?.id || job.recruiterId === currentUser.id)
      );
      setRecruiterJobs(ownedJobs);
      setActiveJobs(jobRes.jobs.filter((job) =>
        isRecruiter && job.status === 'Active'
        && (!currentUser?.id || job.recruiterId === currentUser.id)
      ));
      if (!isMainAdmin && clRes.clients.length > 0) {
        setClientId(current => current || clRes.clients[0].id);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load candidates';
      if (isMainAdmin) setCandidateError(message);
      else showToast(message, 'error');
    } finally {
      if (isMainAdmin) setLoadingCandidates(false);
    }
  }, [currentUser?.id, isMainAdmin, isEvaluatorAdmin, isRecruiter, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useTeAdminAccountSync(() => {
    void loadData();
  }, isEvaluatorAdmin);

  const loadRecommendationsForCandidates = useCallback(async (
    rows: CandidateDto[],
    interviews: InterviewDto[],
    evaluators: EvaluatorProfileDto[]
  ) => {
    if (!isEvaluatorAdmin) return;
    const assignable = rows.filter(
      (candidate) =>
        !candidate.submissionHeld
        && !(candidate.assignedEvaluatorId && candidate.assignedEvaluatorName)
    );
    if (assignable.length === 0) {
      setRecByCandidate({});
      return;
    }

    setRecByCandidate((prev) => {
      const next: Record<string, CandidateRecState> = { ...prev };
      assignable.forEach((candidate) => {
        next[candidate.id] = {
          loading: true,
          options: prev[candidate.id]?.options || [],
          selectedId: prev[candidate.id]?.selectedId || '',
          suggestedId: prev[candidate.id]?.suggestedId || '',
        };
      });
      return next;
    });

    const results = await Promise.all(
      assignable.map(async (candidate) => {
        try {
          const slot = resolveCandidateSlot(candidate);
          const response = await matchingApi.getRecommendations(candidate.id, {
            startIso: slot.startIso,
            endIso: slot.endIso,
            durationMins: slot.durationMins,
            includeUnavailable: true,
            interviewId: candidate.interviewId || undefined,
          });
          const ranked = ensureSuggestedEvaluatorOptions(
            preferByPriorSkillEvaluations(
              response.recommendations || [],
              interviews,
              candidate.primarySkills || []
            ),
            evaluators
          );
          const preferred =
            ranked.find((row) => row.isEligible && row.availabilityStatus === 'Available')
            || ranked.find((row) => row.isEligible)
            || ranked[0]
            || null;
          return {
            candidateId: candidate.id,
            options: ranked,
            suggestedId: preferred?.evaluatorId || '',
            selectedId: preferred?.evaluatorId || '',
          };
        } catch {
          const fallback = ensureSuggestedEvaluatorOptions([], evaluators);
          return {
            candidateId: candidate.id,
            options: fallback,
            suggestedId: fallback[0]?.evaluatorId || '',
            selectedId: fallback[0]?.evaluatorId || '',
          };
        }
      })
    );

    setRecByCandidate((prev) => {
      const next: Record<string, CandidateRecState> = { ...prev };
      results.forEach((result) => {
        const previousSelected = prev[result.candidateId]?.selectedId;
        const keepPrevious =
          previousSelected && result.options.some((option) => option.evaluatorId === previousSelected);
        next[result.candidateId] = {
          loading: false,
          options: result.options,
          suggestedId: result.suggestedId,
          selectedId: keepPrevious ? previousSelected : result.selectedId,
        };
      });
      return next;
    });
  }, [isEvaluatorAdmin]);

  useEffect(() => {
    if (!isEvaluatorAdmin) return;
    void loadRecommendationsForCandidates(candidates, interviewHistory, evaluatorPool);
  }, [candidates, interviewHistory, evaluatorPool, isEvaluatorAdmin, loadRecommendationsForCandidates]);

  const handleConfirmAssign = async (candidate: CandidateDto) => {
    if (!canOpenEvaluationAssignment(candidate)) {
      showToast('This candidate is not awaiting assignment.', 'info');
      return;
    }
    const recState = recByCandidate[candidate.id];
    const options = ensureSuggestedEvaluatorOptions(recState?.options || [], evaluatorPool);
    const selectedId = recState?.selectedId || recState?.suggestedId || options[0]?.evaluatorId || '';
    if (!selectedId) {
      showToast('Select an evaluator before assigning.', 'error');
      return;
    }
    if (candidate.assignedEvaluatorId) {
      showToast('This candidate is already assigned.', 'info');
      return;
    }

    const selectedRec = options.find((row) => row.evaluatorId === selectedId) || null;
    const isSuggested = selectedId === (recState?.suggestedId || options[0]?.evaluatorId);
    setAssigningId(candidate.id);
    try {
      let interviewId = candidate.interviewId;
      const slot = resolveCandidateSlot(candidate, selectedRec);
      if (!interviewId) {
        const created = await interviewsApi.create({
          candidateId: candidate.id,
          durationMins: slot.durationMins,
          timezone: slot.timezone,
        });
        interviewId = created.interview.id;
      }

      const fresh = await candidatesApi.get(candidate.id);
      if (fresh.candidate.assignedEvaluatorId) {
        showToast('This candidate was just assigned elsewhere.', 'error');
        await loadData();
        return;
      }

      await interviewsApi.assignAndSchedule(interviewId, {
        evaluatorId: selectedId,
        startIso: slot.startIso,
        endIso: slot.endIso,
        timezone: slot.timezone,
        isManualOverride: !isSuggested,
        overrideReason: isSuggested
          ? 'Assigned from Evaluation Request using system recommendation'
          : 'Manual evaluator override from Evaluation Request',
        recommendationScore: selectedRec?.totalScore,
        allowUnavailableOverride: selectedRec?.availabilityStatus !== 'Available',
        skipWorkingHoursCheck: true,
      });

      showToast(
        `Assigned ${candidate.name} to ${selectedRec?.evaluatorName || 'selected evaluator'}.`,
        'success'
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to assign evaluator.', 'error');
    } finally {
      setAssigningId(null);
    }
  };

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (clientFilter !== 'All' && c.clientId !== clientFilter) return false;
      if (isEvaluatorAdmin) {
        if (statusFilter !== 'All' && toTeAdminCandidateStatus(c) !== statusFilter) return false;
        if (calendarDate && c.createdDate.slice(0, 10) !== calendarDate) return false;
      } else if (!isAdmin && statusFilter !== 'All' && c.evaluationStatus !== statusFilter) {
        return false;
      }
      if (!isAdmin && !isEvaluatorAdmin && appliedFromDate && c.createdDate.slice(0, 10) < appliedFromDate) return false;
      if (!isAdmin && !isEvaluatorAdmin && appliedToDate && c.createdDate.slice(0, 10) > appliedToDate) return false;
      return true;
    });
  }, [candidates, clientFilter, isAdmin, isEvaluatorAdmin, statusFilter, calendarDate, appliedFromDate, appliedToDate]);

  const openAddDialog = () => {
    extractionRun.current += 1;
    jdExtractionRun.current += 1;
    if (!canRegisterCandidates) return;
    setEditing(null);
    setName('');
    setEmail('');
    setPhone('');
    setPhoneNeedsReview(false);
    setCandidateTouched({});
    setAppliedPosition('');
    setSelectedJobId('');
    setExistingCandidate(null);
    setCandidateSubmissions([]);
    setReactivationReason('');
    setReactivationRequest(null);
    setClientId(clients.find((c) => c.active)?.id || clients[0]?.id || '');
    setPrimarySkillsText('');
    setSecondarySkillsText('');
    setRequiredExperienceYears('');
    setCurrentCompany('');
    setDepartment('');
    setTeam('');
    setLocation('');
    setCandidateTimezone('');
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
    setPhone(normalizeIndianMobileNumber(c.phone || '') || c.phone || '');
    setPhoneNeedsReview(false);
    setCandidateTouched({});
    setAppliedPosition(c.appliedPosition);
    setSelectedJobId(c.jobDatabaseId || '');
    setClientId(c.clientId);
    setPrimarySkillsText(c.primarySkills.join(', '));
    setSecondarySkillsText(c.secondarySkills.join(', '));
    setRequiredExperienceYears(String(c.requiredExperienceYears));
    setCurrentCompany(c.currentCompany || '');
    setDepartment(c.department || '');
    setTeam(c.team || '');
    setLocation(c.location || '');
    setCandidateTimezone(c.candidateTimezone || '');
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

  const previewResume = async (candidate: CandidateDto) => {
    const run = ++resumePreviewRun.current;
    setResumePreview(candidate);
    setResumePreviewUrl('');
    setResumePreviewHtml('');
    setResumePreviewError('');
    setResumePreviewLoading(true);
    try {
      const file = await candidatesApi.resume(candidate.id, candidate.resumeName);
      if (run !== resumePreviewRun.current) return;
      const extension = file.fileName.toLowerCase().split('.').pop();
      if (extension === 'pdf') {
        const header = await file.blob.slice(0, 1024).text();
        if (!header.includes('%PDF-')) throw new Error('The uploaded resume PDF is invalid or corrupted.');
        if (run !== resumePreviewRun.current) return;
        setResumePreviewUrl(URL.createObjectURL(new Blob([file.blob], { type: 'application/pdf' })));
      } else if (extension === 'docx') {
        const prefix = new Uint8Array(await file.blob.slice(0, 4).arrayBuffer());
        if (!(prefix[0] === 0x50 && prefix[1] === 0x4b && prefix[2] === 0x03 && prefix[3] === 0x04)) {
          throw new Error('The uploaded resume DOCX is invalid or corrupted.');
        }
        const mammoth = await import('mammoth/mammoth.browser');
        const result = await mammoth.convertToHtml({ arrayBuffer: await file.blob.arrayBuffer() });
        if (!result.value.trim()) throw new Error('No readable content was found in the uploaded resume.');
        if (run !== resumePreviewRun.current) return;
        setResumePreviewHtml(result.value);
      } else {
        throw new Error('This resume format cannot be previewed. Upload a PDF or DOCX resume.');
      }
    } catch (err) {
      if (run === resumePreviewRun.current) setResumePreviewError(err instanceof Error ? err.message : 'Unable to preview the uploaded resume.');
    } finally {
      if (run === resumePreviewRun.current) setResumePreviewLoading(false);
    }
  };

  const closeResumePreview = () => {
    resumePreviewRun.current += 1;
    setResumePreview(null);
    setResumePreviewUrl('');
    setResumePreviewHtml('');
    setResumePreviewError('');
  };

  useEffect(() => {
    if (!resumePreviewUrl) return undefined;
    return () => URL.revokeObjectURL(resumePreviewUrl);
  }, [resumePreviewUrl]);

  const setCandidateActiveStatus = async (candidate: CandidateDto) => {
    if (updatingCandidateStatusIds.current.has(candidate.id)) return;
    const nextStatus = candidate.candidateStatus === 'Inactive' ? 'Active' : 'Inactive';
    const previousStatus = candidate.candidateStatus || 'Active';
    updatingCandidateStatusIds.current.add(candidate.id);
    setUpdatingCandidateStatusId(candidate.id);
    setCandidates((current) => current.map((item) => item.id === candidate.id
      ? { ...item, candidateStatus: nextStatus }
      : item));
    try {
      const result = await candidatesApi.update(candidate.id, { candidateStatus: nextStatus });
      setCandidates((current) => current.map((item) => item.id === candidate.id
        ? { ...item, ...(result.candidate || {}), candidateStatus: nextStatus }
        : item));
      showToast(`${candidate.name} marked ${nextStatus.toLowerCase()}`, 'success');
    } catch (err) {
      setCandidates((current) => current.map((item) => item.id === candidate.id
        ? { ...item, candidateStatus: previousStatus }
        : item));
      showToast(err instanceof Error ? err.message : 'Unable to update candidate status.', 'error');
    } finally {
      updatingCandidateStatusIds.current.delete(candidate.id);
      setUpdatingCandidateStatusId('');
    }
  };

  const downloadJobDescription = async (candidate: CandidateDto) => {
    try {
      const document = await getCandidateJobDescription(candidate.id);
      if (document) {
        const url = URL.createObjectURL(document.blob);
        const link = window.document.createElement('a');
        link.href = url;
        link.download = document.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      if (isEvaluatorAdmin && candidate.jobDescription?.trim()) {
        const pdfBytes = buildJobDescriptionPdfBytes({
          candidateName: candidate.name,
          appliedPosition: candidate.appliedPosition,
          clientName: candidate.clientName,
          requiredSkills: [...(candidate.primarySkills || []), ...(candidate.secondarySkills || [])],
          jobDescription: candidate.jobDescription,
        });
        const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = window.document.createElement('a');
        link.href = url;
        link.download = `${candidate.appliedPosition.replace(/\s+/g, '_') || 'Job'}_Description.pdf`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      if (isEvaluatorAdmin) {
        showToast('Job Description not available for this candidate.', 'info');
        return;
      }
      setJdPreview(candidate);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to download the JD document.', 'error');
    }
  };

  const getRecruiterJobDescription = async (candidate: CandidateDto) => {
    let job = candidate.jobDatabaseId
      ? recruiterJobs.find((item) => item.id === candidate.jobDatabaseId)
      : undefined;
    if (!job && candidate.jobId) {
      job = recruiterJobs.find((item) => item.jobId === candidate.jobId);
    }
    if (!job && candidate.jobDatabaseId) {
      try {
        const result = await jobsApi.get(candidate.jobDatabaseId);
        if (result?.job?.id === candidate.jobDatabaseId) job = result.job;
      } catch {
        // Fall back to candidate-associated document storage and text if available.
      }
    }

    if (job?.jobDescriptionBase64?.trim()) {
      const fileReference = job.jobDescriptionBase64.trim();
      const fileName = job.jobDescriptionFileName || 'job-description.pdf';
      const extension = fileName.toLowerCase().split('.').pop();
      const contentType = extension === 'pdf' ? 'application/pdf'
        : extension === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : extension === 'doc' ? 'application/msword' : 'application/octet-stream';
      let blob: Blob;
      if (/^(data:|blob:|https?:\/\/)/i.test(fileReference)) {
        const response = await fetch(fileReference);
        if (!response.ok) throw new Error(`Unable to read the associated JD file (HTTP ${response.status}).`);
        blob = await response.blob();
      } else {
        try {
          const bytes = Uint8Array.from(atob(fileReference.replace(/\s/g, '')), (character) => character.charCodeAt(0));
          blob = new Blob([bytes], { type: contentType });
        } catch {
          throw new Error('The associated JD file reference is invalid.');
        }
      }
      if (!blob.size) throw new Error('The associated JD file is empty or unavailable.');
      return { name: fileName, blob, text: '', title: job.jobTitle || candidate.appliedPosition || 'Job Description' };
    }

    const storedDocument = await getCandidateJobDescription(candidate.id);
    if (storedDocument) {
      return {
        name: storedDocument.name,
        blob: storedDocument.blob,
        text: '',
        title: job?.jobTitle || candidate.appliedPosition || 'Job Description',
      };
    }
    const text = (typeof job?.jobDescriptionText === 'string' && job.jobDescriptionText.trim())
      || (typeof candidate.jobDescription === 'string' && candidate.jobDescription.trim())
      || '';
    if (text) return { name: '', blob: null, text, title: job?.jobTitle || candidate.appliedPosition || 'Job Description' };
    throw new Error('No JD file or description is associated with this candidate.');
  };

  const downloadRecruiterJobDescription = async (candidate: CandidateDto) => {
    try {
      const document = await getRecruiterJobDescription(candidate);
      if (!document.blob) {
        showToast('There is no original JD file to download for this candidate.', 'info');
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

  const previewRecruiterJobDescription = async (candidate: CandidateDto) => {
    setRecruiterJdPreview(candidate);
    setRecruiterJdPreviewUrl('');
    setRecruiterJdPreviewHtml('');
    setRecruiterJdPreviewText('');
    setRecruiterJdPreviewError('');
    setRecruiterJdPreviewLoading(true);
    try {
      const document = await getRecruiterJobDescription(candidate);
      if (!document.blob) {
        setRecruiterJdPreviewText(document.text);
        return;
      }
      const extension = document.name.toLowerCase().split('.').pop();
      if (extension === 'pdf') {
        const header = await document.blob.slice(0, 1024).text();
        if (!header.includes('%PDF-')) throw new Error('The associated JD PDF is invalid or corrupted.');
        setRecruiterJdPreviewUrl(URL.createObjectURL(new Blob([document.blob], { type: 'application/pdf' })));
      } else if (extension === 'docx') {
        const prefix = new Uint8Array(await document.blob.slice(0, 4).arrayBuffer());
        if (!(prefix[0] === 0x50 && prefix[1] === 0x4b && prefix[2] === 0x03 && prefix[3] === 0x04)) {
          throw new Error('The associated JD DOCX is invalid or corrupted.');
        }
        // @ts-expect-error mammoth does not publish declarations for its browser entry point.
        const mammoth = await import('mammoth/mammoth.browser');
        const result = await mammoth.convertToHtml({ arrayBuffer: await document.blob.arrayBuffer() });
        if (!result.value.trim()) throw new Error('No readable content was found in the associated JD DOCX.');
        setRecruiterJdPreviewHtml(result.value);
      } else {
        throw new Error('This JD file type cannot be previewed. PDF and DOCX files are supported.');
      }
    } catch (error) {
      setRecruiterJdPreviewError(error instanceof Error ? error.message : 'Unable to preview the associated JD.');
    } finally {
      setRecruiterJdPreviewLoading(false);
    }
  };

  const closeRecruiterJobDescriptionPreview = () => {
    setRecruiterJdPreview(null);
    setRecruiterJdPreviewUrl('');
  };

  useEffect(() => () => {
    if (recruiterJdPreviewUrl) URL.revokeObjectURL(recruiterJdPreviewUrl);
  }, [recruiterJdPreviewUrl]);

  const normalizeEmail = (value: unknown) =>
    typeof value === 'string' ? value.trim().toLowerCase() : '';

  const normalizePhone = (value: unknown) =>
    typeof value === 'string' ? normalizeIndianMobileNumber(value) : '';

  const readMockArray = <T,>(key: string): T[] => {
    try {
      const saved = localStorage.getItem(key);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed as T[] : [];
    } catch {
      return [];
    }
  };

  const saveMockArray = <T,>(key: string, value: T[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Keep the current UI usable if browser storage is unavailable.
    }
  };

  const findExistingCandidate = (email: string, phone: string, candidateName: string) => {
    const normalizedEmail = normalizeEmail(email);
    const normalizedPhone = normalizePhone(phone);
    if (!normalizedEmail && !normalizedPhone) return null;
    return candidates.find((candidate) => {
      const emailMatches = normalizedEmail && normalizeEmail(candidate.email) === normalizedEmail;
      const phoneMatches = normalizedPhone && normalizePhone(candidate.phone) === normalizedPhone;
      return Boolean(emailMatches || phoneMatches);
    }) || null;
  };

  const loadCandidateSubmissionHistory = (candidateId: string) => {
    const submissions = readMockArray<CandidateJobSubmission>('sylvaeval_candidate_job_submissions');
    const rehydrated = submissions.filter((submission) => submission.candidateId === candidateId);
    const candidate = candidates.find((item) => item.id === candidateId);
    if (!rehydrated.length && candidate) {
      return [{
        id: `HIST-${candidate.id}`,
        candidateId: candidate.id,
        jobId: candidate.jobId || '',
        jobTitle: candidate.jobTitle || candidate.appliedPosition,
        clientName: candidate.clientName,
        recruiterName: candidate.recruiterName,
        submittedAt: candidate.createdDate,
        status: candidate.evaluationStatus,
      }].filter((submission) => submission.jobId);
    }
    return rehydrated;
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
    setPhoneNeedsReview(false);
    if (extractedFields.includes('experience')) setRequiredExperienceYears('');
    if (extractedFields.includes('company')) setCurrentCompany('');
    if (extractedFields.includes('location')) setLocation('');
    if (extractedFields.includes('timezone')) setCandidateTimezone('');
    if (extractedFields.includes('skills')) setPrimarySkillsText('');
    if (extractedFields.includes('secondarySkills')) setSecondarySkillsText('');
    setExtractedFields([]);
    setExtractionState('processing');

    try {
      const details = await extractResumeForCandidate(file);
      if (run !== extractionRun.current) return;

      const populated: string[] = [];
      if (details.name) { setName(details.name); populated.push('name'); }
      if (details.appliedPosition && !appliedPosition) {
        setAppliedPosition(details.appliedPosition);
        populated.push('position');
      }
      if (details.email) { setEmail(details.email); populated.push('email'); }
      if (details.phone) { setPhone(details.phone); populated.push('phone'); }
      setPhoneNeedsReview(Boolean(details.phoneAmbiguous));
      if (details.experienceYears !== undefined) {
        setRequiredExperienceYears(String(details.experienceYears));
        populated.push('experience');
      }
      if (details.currentCompany) { setCurrentCompany(details.currentCompany); populated.push('company'); }
      if (typeof details.location === 'string' && details.location.trim()) {
        setLocation(details.location.trim());
        populated.push('location');
      }
      if (typeof details.suggestedTimezone === 'string' && details.suggestedTimezone.trim()) {
        setCandidateTimezone(details.suggestedTimezone.trim());
        populated.push('timezone');
      }
      if (details.primarySkills?.length) {
        setPrimarySkillsText(details.primarySkills.join(', '));
        populated.push('skills');
      }
      if (details.secondarySkills?.length) {
        setSecondarySkillsText(details.secondarySkills.join(', '));
        populated.push('secondarySkills');
      }
      if (isRecruiter) {
        const match = findExistingCandidate(details.email || '', details.phone || '', details.name || '');
        setExistingCandidate(match);
        if (match) {
          setCandidateSubmissions(loadCandidateSubmissionHistory(match.id));
          setSelectedJobId('');
          const requests = readMockArray<CandidateReactivationRequest>('sylvaeval_candidate_reactivation_requests');
          setReactivationRequest(requests.find((request) =>
            request.candidateId === match.id && request.status === 'Pending Approval'
          ) || null);
        } else {
          setCandidateSubmissions([]);
          setReactivationRequest(null);
        }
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
    setPhoneNeedsReview(false);
    setExtractionState('idle');
    setExtractedFields([]);
    setCandidateTimezone('');
    setExistingCandidate(null);
    setCandidateSubmissions([]);
    setReactivationRequest(null);
    setReactivationReason('');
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
      const details = await extractJobDescriptionForCandidate(file);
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
        setJdError(err instanceof Error ? err.message : 'Unable to extract job description details.');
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
    if (import.meta.env.DEV) {
      console.debug('[candidate-form] handleSave entered');
      console.debug('[candidate-form] values captured', {
        namePresent: Boolean(name.trim()),
        emailPresent: Boolean(email.trim()),
        phonePresent: Boolean(phone.trim()),
        experiencePresent: String(requiredExperienceYears ?? '').trim() !== '',
        appliedPositionPresent: Boolean(appliedPosition.trim()),
        clientSelected: Boolean(clientId),
        locationPresent: Boolean(location.trim()),
        timezonePresent: Boolean(candidateTimezone.trim()),
        primarySkillCount: primarySkillsText.split(',').filter((skill) => skill.trim()).length,
        secondarySkillCount: secondarySkillsText.split(',').filter((skill) => skill.trim()).length,
        resumeSelected: Boolean(resumeFile),
      });
    }
    setFormError('');
    if (submittingRef.current) return;
    const phoneError = validateCandidatePhone(phone);
    if (phoneError) {
      setCandidateTouched((previous) => ({ ...previous, phone: true }));
      setFormError(phoneError);
      return;
    }
    if (extractionState === 'processing' || jdExtractionState === 'processing') {
      setFormError('Please wait for document extraction to finish before creating the candidate.');
      return;
    }
    const primarySkills = primarySkillsText.split(',').map((s) => s.trim()).filter(Boolean);
    const secondarySkills = secondarySkillsText.split(',').map((s) => s.trim()).filter(Boolean);
    const selectedJob = activeJobs.find((job) => job.id === selectedJobId) || null;
    if (isRecruiter && !editing && !selectedJob) {
      setFormError('Select an active job before creating the candidate.');
      return;
    }
    if (isRecruiter && existingCandidate && selectedJob) {
      const candidateStatus = existingCandidate.candidateStatus || 'Active';
      const existingJobIds = new Set([
        existingCandidate.jobId || '',
        ...candidateSubmissions.map((submission) => submission.jobId),
      ]);
      if (existingJobIds.has(selectedJob.jobId)) {
        setFormError('This candidate has already been submitted for the selected Job ID.');
        return;
      }
      if (candidateStatus === 'Inactive') {
        if (!reactivationReason.trim()) {
          setFormError('Enter a reason to request reactivation for this inactive candidate.');
          return;
        }
        const request: CandidateReactivationRequest = {
          id: `REA-${Date.now()}`,
          candidateId: existingCandidate.id,
          jobId: selectedJob.jobId,
          jobTitle: selectedJob.jobTitle,
          clientName: selectedJob.clientName,
          requestingRecruiter: currentUser?.name || 'Recruiter',
          reason: reactivationReason.trim(),
          status: 'Pending Approval',
          requestedAt: new Date().toISOString(),
        };
        const requests = readMockArray<CandidateReactivationRequest>('sylvaeval_candidate_reactivation_requests');
        saveMockArray('sylvaeval_candidate_reactivation_requests', [request, ...requests]);
        setReactivationRequest(request);
        showToast('Reactivation request submitted for approval', 'success');
        setFormOpen(false);
        return;
      }

      const submission: CandidateJobSubmission = {
        id: `SUB-${Date.now()}`,
        candidateId: existingCandidate.id,
        jobId: selectedJob.jobId,
        jobTitle: selectedJob.jobTitle,
        clientName: selectedJob.clientName,
        recruiterName: currentUser?.name || 'Recruiter',
        submittedAt: new Date().toISOString(),
        status: 'Requested',
      };
      const submissions = readMockArray<CandidateJobSubmission>('sylvaeval_candidate_job_submissions');
      const duplicate = submissions.some((item) =>
        item.candidateId === submission.candidateId && item.jobId === submission.jobId
      );
      if (duplicate) {
        setFormError('This candidate and Job ID combination already exists.');
        return;
      }
      saveMockArray('sylvaeval_candidate_job_submissions', [submission, ...submissions]);
      setCandidateSubmissions((previous) => [submission, ...previous]);
      showToast(`Existing candidate submitted for ${selectedJob.jobId}`, 'success');
      setFormOpen(false);
      await loadData();
      return;
    }

    const validationErrors: Record<string, string> = {
      name: validateCandidateName(name),
      email: validateCandidateEmail(email),
      experience: validateCandidateExperience(String(requiredExperienceYears ?? '')),
      appliedPosition: validateAppliedPosition(appliedPosition),
      client: validateCandidateClient(clientId),
      location: validateCandidateLocation(location),
      timezone: validateCandidateTimezone(candidateTimezone),
      primarySkills: validateCandidateSkills(primarySkillsText, true),
      secondarySkills: validateCandidateSkills(secondarySkillsText, false),
    };
    const invalidFields = Object.entries(validationErrors)
      .filter(([, error]) => Boolean(error))
      .map(([field]) => field);
    if (import.meta.env.DEV) {
      console.debug('[candidate-form] validation result', {
        valid: invalidFields.length === 0,
        invalidFields,
      });
    }
    const firstError = Object.values(validationErrors).find(Boolean) || '';
    if (firstError) {
      setFormError(firstError);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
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
          phone,
          appliedPosition: appliedPosition.trim(),
          clientId,
          requiredExperienceYears: Number(requiredExperienceYears),
          currentCompany,
          ...(isMainAdmin ? { team } : { department }),
          location: location.trim(),
          candidateTimezone,
          jobDescription,
          resumeBase64,
          resumeName,
          primarySkills,
          secondarySkills,
          ...(isRecruiter && selectedJob && 'jobId' in selectedJob ? {
            jobDatabaseId: selectedJob.id,
            jobId: String((selectedJob as JobRecord).jobId || ''),
            jobTitle: String((selectedJob as JobRecord).jobTitle || ''),
            jobLocation: String((selectedJob as JobRecord).jobLocation || ''),
            workingLocationType: (selectedJob as JobRecord).workingLocationType,
            jobDescriptionFileName: String((selectedJob as JobRecord).jobDescriptionFileName || ''),
            jobShift: (selectedJob as JobRecord).jobShift,
            shiftStartTime: (selectedJob as JobRecord).shiftStartTime,
            shiftEndTime: (selectedJob as JobRecord).shiftEndTime,
            timeZone: (selectedJob as JobRecord).timeZone,
            workingDays: (selectedJob as JobRecord).workingDays,
            weeklyOff: (selectedJob as JobRecord).weeklyOff,
            clientId: (selectedJob as JobRecord).clientId || clientId,
            clientName: (selectedJob as JobRecord).clientName || '',
          } : isRecruiter && editing ? {
            jobDatabaseId: editing.jobDatabaseId,
            jobId: editing.jobId,
            jobTitle: editing.jobTitle,
            jobLocation: editing.jobLocation,
            workingLocationType: editing.workingLocationType,
            jobDescriptionFileName: editing.jobDescriptionFileName,
            jobShift: editing.jobShift,
            shiftStartTime: editing.shiftStartTime,
            shiftEndTime: editing.shiftEndTime,
            timeZone: editing.timeZone,
            workingDays: editing.workingDays,
            weeklyOff: editing.weeklyOff,
          } : {}),
        });
        if (jdFile) {
          try {
            await candidatesApi.uploadJd(editing.id, jdFile);
          } catch (error) {
            setFormError(
              `Candidate details were updated, but the JD document could not be saved. The existing JD remains unchanged. ${error instanceof Error ? error.message : 'Unknown storage error.'
              }`
            );
            return;
          }
        }
        showToast(`Updated candidate ${name.trim()}`, 'success');
      } else {
        if (import.meta.env.DEV) console.debug('[candidate-form] submission allowed');
        if (import.meta.env.DEV) console.debug('[candidate-form] calling candidatesApi.create');
        const created = await candidatesApi.create({
          name: name.trim(),
          email: email.trim(),
          phone,
          appliedPosition: appliedPosition.trim(),
          clientId,
          ...(isMainAdmin ? { team } : { department }),
          requiredExperienceYears: Number(requiredExperienceYears),
          currentCompany,
          location: location.trim(),
          candidateTimezone,
          jobDescription,
          resumeBase64,
          resumeName,
          primarySkills,
          secondarySkills,
          createInterviewRequest: false,
          ...(isRecruiter && selectedJob ? {
            jobDatabaseId: selectedJob.id,
            jobId: (selectedJob as JobRecord).jobId,
            jobTitle: (selectedJob as JobRecord).jobTitle,
            jobLocation: (selectedJob as JobRecord).jobLocation,
            workingLocationType: (selectedJob as JobRecord).workingLocationType,
            jobDescriptionFileName: (selectedJob as JobRecord).jobDescriptionFileName,
            jobShift: (selectedJob as JobRecord).jobShift,
            shiftStartTime: (selectedJob as JobRecord).shiftStartTime,
            shiftEndTime: (selectedJob as JobRecord).shiftEndTime,
            timeZone: (selectedJob as JobRecord).timeZone,
            workingDays: (selectedJob as JobRecord).workingDays,
            weeklyOff: (selectedJob as JobRecord).weeklyOff,
            clientId: (selectedJob as JobRecord).clientId,
            clientName: (selectedJob as JobRecord).clientName,
          } : {}),
        });
        if (import.meta.env.DEV) {
          console.debug('[candidate-form] API response received', {
            candidateCreated: Boolean(created.candidate?.id),
          });
        }
        showToast(`Registered ${created.candidate.name}`, 'success');
        if (jdFile) {
          try {
            await candidatesApi.uploadJd(created.candidate.id, jdFile);
          } catch (error) {
            showToast(
              `Candidate registered, but the JD document could not be stored in this browser: ${error instanceof Error ? error.message : 'Unknown storage error.'
              }`,
              'error'
            );
          }
        }
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      if (import.meta.env.DEV) {
        console.debug('[candidate-form] API error caught', {
          errorType: err instanceof Error ? err.name : 'UnknownError',
        });
      }
      setFormError(err instanceof Error ? err.message : 'Unable to save candidate.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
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

  const formatCandidateSchedule = (r: CandidateDto) =>
    r.scheduledStart
      ? formatDateTime(
        r.scheduledStart,
        r.market === 'US' ? 'America/New_York' : r.market === 'UK' ? 'Europe/London' : 'Asia/Kolkata'
      )
      : 'Date/Time Not Set';

  const openResume = (r: CandidateDto) => {
    if (r.hasResumeFile) {
      void downloadResume(r);
    } else if (r.resumeUrl) {
      window.open(r.resumeUrl, '_blank', 'noopener,noreferrer');
    } else {
      setResumePreview(r);
    }
  };

  const getMappedJobId = (candidate: CandidateDto) =>
    (candidate.jobDatabaseId
      ? recruiterJobs.find((job) => job.id === candidate.jobDatabaseId)?.jobId
      : undefined)
    || recruiterJobs.find((job) => Boolean(candidate.jobId) && job.jobId === candidate.jobId)?.jobId
    || candidate.jobId || '—';

  const teAdminEllipsisSx = {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  } as const;

  const teAdminTooltipSlotProps = {
    tooltip: {
      sx: {
        maxWidth: 360,
        fontSize: '0.78rem',
        lineHeight: 1.45,
        fontWeight: 500,
        px: 1.25,
        py: 0.85,
      },
    },
  };

  const evaluatorAdminColumns: ColumnDef<CandidateDto>[] = [
    {
      id: 'name',
      label: 'Candidate Name',
      sortable: true,
      sortValue: (r) => r.name,
      minWidth: 140,
      render: (r) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, maxWidth: '100%' }}>
          <Avatar
            sx={{
              width: 28,
              height: 28,
              fontSize: '0.65rem',
              fontWeight: 600,
              flexShrink: 0,
              bgcolor: 'color-mix(in srgb, var(--color-bg-subtle) 80%, var(--dk-subtle, #dbe3ea))',
              color: 'var(--color-text-secondary)',
              border: '1px solid color-mix(in srgb, var(--color-border) 70%, transparent)',
            }}
          >
            {getCandidateInitials(r.name)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 600, fontSize: '0.8125rem', lineHeight: 1.3, color: 'var(--color-text-primary)', ...teAdminEllipsisSx }}>
              {r.name}
            </Typography>
          </Box>
        </Box>
      ),
    },
    {
      id: 'position',
      label: 'Job Position',
      sortable: true,
      sortValue: (r) => r.appliedPosition,
      minWidth: 100,
      render: (r) => (
        <Tooltip title={r.appliedPosition} arrow enterDelay={400} slotProps={teAdminTooltipSlotProps}>
          <Typography sx={{ fontSize: '0.84rem', fontWeight: 500, lineHeight: 1.4, color: 'var(--color-text-primary)', ...teAdminEllipsisSx }}>
            {r.appliedPosition || '—'}
          </Typography>
        </Tooltip>
      ),
    },
    {
      id: 'client',
      label: 'Client',
      sortable: true,
      sortValue: (r) => r.clientName,
      minWidth: 90,
      render: (r) => (
        <Tooltip title={r.clientName} arrow enterDelay={400} slotProps={teAdminTooltipSlotProps}>
          <Typography sx={{ fontSize: '0.84rem', fontWeight: 500, lineHeight: 1.4, color: 'var(--color-text-primary)', ...teAdminEllipsisSx }}>
            {r.clientName || '—'}
          </Typography>
        </Tooltip>
      ),
    },
    {
      id: 'exp',
      label: 'Exp.',
      minWidth: 64,
      render: (r) => (
        <Typography className="tabular-nums" sx={{ fontWeight: 500, fontSize: '0.84rem', color: 'var(--color-text-primary)' }}>
          {Number.isFinite(r.requiredExperienceYears) ? `${r.requiredExperienceYears} yrs` : '—'}
        </Typography>
      ),
    },
    {
      id: 'skills',
      label: 'Primary Skills',
      minWidth: 120,
      render: (r) => {
        const skills = r.primarySkills || [];
        const visible = skills.slice(0, 2);
        const hidden = Math.max(0, skills.length - visible.length);
        return (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, maxWidth: '100%' }}>
            {visible.map((skill) => (
              <Chip
                key={skill}
                size="small"
                label={skill}
                sx={{
                  height: 22,
                  maxWidth: 108,
                  fontSize: '0.68rem',
                  fontWeight: 500,
                  backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 70%, var(--dk-surface, #fff))',
                  border: '1px solid color-mix(in srgb, var(--color-border) 75%, transparent)',
                  color: 'var(--color-text-secondary)',
                  '& .MuiChip-label': { px: 0.75, overflow: 'hidden', textOverflow: 'ellipsis' },
                }}
              />
            ))}
            {hidden > 0 && (
              <Tooltip title={skills.join(', ')} arrow enterDelay={300} slotProps={teAdminTooltipSlotProps}>
                <Chip
                  size="small"
                  label={`+${hidden}`}
                  sx={{
                    height: 22,
                    fontSize: '0.66rem',
                    fontWeight: 600,
                    backgroundColor: 'transparent',
                    border: '1px solid color-mix(in srgb, var(--color-border) 70%, transparent)',
                    color: 'var(--color-text-secondary)',
                    '& .MuiChip-label': { px: 0.65 },
                  }}
                />
              </Tooltip>
            )}
            {skills.length === 0 && (
              <Typography variant="caption" color="text.secondary">—</Typography>
            )}
          </Box>
        );
      },
    },
    {
      id: 'recruiter',
      label: 'Recruiter',
      sortable: true,
      sortValue: (r) => r.recruiterName || '',
      minWidth: 90,
      render: (r) => (
        <Typography sx={{ fontSize: '0.84rem', fontWeight: 500, color: 'var(--color-text-primary)', ...teAdminEllipsisSx }}>
          {r.recruiterName || '—'}
        </Typography>
      ),
    },
    {
      id: 'evaluator',
      label: 'Evaluator',
      minWidth: 150,
      render: (r) => {
        const isAssigned = Boolean(r.assignedEvaluatorId && r.assignedEvaluatorName);
        const needsEvaluatorPick = !isAssigned && !r.submissionHeld;
        const recState = recByCandidate[r.id];
        const options = ensureSuggestedEvaluatorOptions(
          recState?.options?.length ? recState.options : [],
          evaluatorPool
        );
        const suggestedId = recState?.suggestedId || options[0]?.evaluatorId || '';
        const selectedId = recState?.selectedId || suggestedId;
        const selected = options.find((row) => row.evaluatorId === selectedId) || options[0] || null;
        const isSuggested = Boolean(selected && selected.evaluatorId === (suggestedId || options[0]?.evaluatorId));
        if (isAssigned) {
          return (
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 0.15,
                minWidth: 0,
                maxWidth: '100%',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <Typography sx={{ fontSize: '0.8rem', fontWeight: 600, lineHeight: 1.25, color: 'var(--color-text-primary)', ...teAdminEllipsisSx }}>
                {r.assignedEvaluatorName}
              </Typography>
              <Typography sx={{ fontSize: '0.65rem', fontWeight: 500, color: 'var(--color-text-secondary)', lineHeight: 1.15 }}>
                Assigned
              </Typography>
            </Box>
          );
        }

        if (!needsEvaluatorPick) {
          return (
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <Typography sx={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>—</Typography>
            </Box>
          );
        }

        if (recState?.loading && !(recState.options || []).length) {
          return (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CircularProgress size={14} />
              <Typography variant="caption" color="text.secondary">Matching…</Typography>
            </Box>
          );
        }

        const safeSelectedId = options.some((option) => option.evaluatorId === selectedId)
          ? selectedId
          : (options[0]?.evaluatorId || '');

        return (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 0.25,
              minWidth: 0,
              width: '100%',
              maxWidth: '100%',
              position: 'relative',
              zIndex: 1,
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <TextField
              select
              size="small"
              fullWidth
              value={safeSelectedId}
              slotProps={{
                select: {
                  displayEmpty: true,
                  MenuProps: {
                    disablePortal: false,
                    sx: {
                      zIndex: 1400,
                      '& .MuiPaper-root': {
                        maxHeight: 280,
                        minWidth: 220,
                      },
                    },
                  },
                  renderValue: (value: unknown) => {
                    const current = options.find((option) => option.evaluatorId === value) || options[0];
                    if (!current) return 'Select evaluator';
                    return current.evaluatorName;
                  },
                },
              }}
              onChange={(event) => {
                const nextId = event.target.value;
                setRecByCandidate((prev) => ({
                  ...prev,
                  [r.id]: {
                    loading: false,
                    options,
                    suggestedId,
                    selectedId: nextId,
                  },
                }));
              }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  height: 30,
                  borderRadius: '6px',
                  backgroundColor: 'var(--dk-surface, #fff)',
                  fontSize: '0.75rem',
                  fontWeight: 500,
                },
                '& .MuiSelect-select': {
                  py: 0.35,
                  display: 'flex',
                  alignItems: 'center',
                },
              }}
            >
              {options.map((option, index) => (
                <MenuItem key={option.evaluatorId} value={option.evaluatorId} dense>
                  <Box sx={{ minWidth: 0, py: 0.25, pr: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.25, fontSize: '0.8rem' }}>
                      {option.evaluatorName}
                      {option.evaluatorId === suggestedId
                        ? ' · Top match'
                        : index < 5
                          ? ' · Suggested'
                          : ''}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>
                      {option.availabilityStatus}
                      {option.matchedSkills[0]
                        ? ` · ${option.matchedSkills[0].skillName} ${option.matchedSkills[0].evaluatorExperienceYears}y`
                        : ''}
                      {` · ${option.totalScore}%`}
                    </Typography>
                  </Box>
                </MenuItem>
              ))}
            </TextField>
            <Typography
              sx={{
                fontSize: '0.66rem',
                fontWeight: 500,
                color: 'var(--color-text-secondary)',
                lineHeight: 1.2,
                ...teAdminEllipsisSx,
              }}
            >
              {isSuggested ? 'Suggested' : 'Selected'}
              {selected ? ` · ${selected.availabilityStatus}` : ''}
            </Typography>
          </Box>
        );
      },
    },
    {
      id: 'status',
      label: 'Status',
      minWidth: 78,
      render: (r) => (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            justifyContent: 'center',
            gap: 0.2,
            maxWidth: '100%',
          }}
        >
          <StatusBadge status={toTeAdminCandidateStatus(r)} />
          {r.submissionHeld && (
            <Typography
              sx={{
                fontSize: '0.64rem',
                fontWeight: 500,
                color: 'var(--color-error-text)',
                lineHeight: 1.15,
              }}
            >
              Held
            </Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: 96,
      render: (r) => {
        const canAssign = canOpenEvaluationAssignment(r);
        const actionIconSx = {
          width: 28,
          height: 28,
          p: 0,
          flexShrink: 0,
          borderRadius: '6px',
          border: '1px solid color-mix(in srgb, var(--color-border) 75%, transparent)',
          backgroundColor: 'var(--dk-surface, #fff)',
          color: 'var(--color-text-secondary)',
          '&:hover': {
            backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 70%, var(--dk-surface, #fff))',
            color: 'var(--color-text-primary)',
            borderColor: 'var(--color-border)',
          },
          '&.Mui-disabled': {
            opacity: 0.45,
          },
        } as const;
        return (
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'nowrap',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: 0.4,
              width: '100%',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <Tooltip title="View Resume & JD" arrow>
              <IconButton
                size="small"
                aria-label={`Open documents for ${r.name}`}
                onClick={() => openCandidateDetailsDrawer(r)}
                sx={actionIconSx}
              >
                <VisibilityOutlinedIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>

            {canAssign ? (
              <Tooltip title="Assign selected evaluator" arrow>
                <span>
                  <IconButton
                    size="small"
                    aria-label={`Assign evaluator for ${r.name}`}
                    disabled={
                      assigningId === r.id
                      || !(
                        recByCandidate[r.id]?.selectedId
                        || recByCandidate[r.id]?.suggestedId
                        || ensureSuggestedEvaluatorOptions(recByCandidate[r.id]?.options || [], evaluatorPool)[0]?.evaluatorId
                      )
                    }
                    onClick={() => void handleConfirmAssign(r)}
                    sx={{
                      ...actionIconSx,
                      borderColor: 'color-mix(in srgb, var(--color-primary) 35%, var(--color-border))',
                      color: 'var(--color-primary)',
                      '&:hover': {
                        backgroundColor: 'var(--color-primary-soft-bg)',
                        color: 'var(--color-primary)',
                        borderColor: 'var(--color-primary)',
                      },
                    }}
                  >
                    {assigningId === r.id
                      ? <CircularProgress size={14} color="inherit" />
                      : <HowToRegOutlinedIcon sx={{ fontSize: 16 }} />}
                  </IconButton>
                </span>
              </Tooltip>
            ) : (
              <Box sx={{ width: 28, height: 28, flexShrink: 0 }} aria-hidden />
            )}
          </Box>
        );
      },
    },
    {
      id: 'evaluatorChangeRequest',
      label: 'Change Request',
      minWidth: 92,
      render: (r) => {
        const label = evaluatorChangeRequestLabel(r.id);
        const request = swapRequestsByCandidate[r.id];
        const indicatorColor =
          label === 'Pending'
            ? 'var(--color-pending-text)'
            : label === 'Approved'
              ? 'var(--color-success-text)'
              : label === 'Rejected'
                ? 'var(--color-error-text)'
                : 'var(--color-text-secondary)';
        const indicatorDot =
          label === 'Pending'
            ? 'var(--color-pending-dot, var(--color-pending-text))'
            : label === 'Approved'
              ? 'var(--color-success-dot, var(--color-success-text))'
              : label === 'Rejected'
                ? 'var(--color-error-dot, var(--color-error-text))'
                : 'var(--color-text-secondary)';

        if (label === 'No Request' || !request) {
          return (
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <Typography sx={{ fontSize: '0.7rem', color: 'var(--color-text-secondary)', fontWeight: 500, lineHeight: 1.2 }}>
                No Request
              </Typography>
            </Box>
          );
        }
        return (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              justifyContent: 'center',
              gap: 0.1,
              maxWidth: '100%',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
              <Box
                component="span"
                sx={{
                  width: 5,
                  height: 5,
                  borderRadius: '50%',
                  backgroundColor: indicatorDot,
                  flexShrink: 0,
                }}
              />
              <Typography sx={{ fontSize: '0.7rem', fontWeight: 600, color: indicatorColor, lineHeight: 1.15 }}>
                {label}
              </Typography>
            </Box>
            <Button
              size="small"
              variant="text"
              onClick={() => setSelectedSwitchRequest(request)}
              sx={{
                p: 0,
                minWidth: 0,
                height: 'auto',
                mt: 0,
                fontSize: '0.65rem',
                fontWeight: 500,
                lineHeight: 1.15,
                textTransform: 'none',
                color: 'var(--color-text-secondary)',
                '&:hover': { backgroundColor: 'transparent', color: 'var(--color-primary)', textDecoration: 'underline' },
              }}
            >
              View Details
            </Button>
          </Box>
        );
      },
    },
  ];

  const columns: ColumnDef<CandidateDto>[] = [
    {
      id: 'name',
      label: isRecruiter ? 'Candidate' : 'Candidate & Position',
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
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {isEvaluatorAdmin ? r.appliedPosition : `${r.id} · ${r.appliedPosition}`}
          </Typography>
          <Typography variant="caption" color="text.secondary">{isMainAdmin ? r.team || 'Unassigned' : r.department} · {r.market}</Typography>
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
            onClick={() => isRecruiter ? void previewResume(r) : openResume(r)}
            sx={{
              p: isRecruiter ? '2px 8px' : 0,
              minWidth: isRecruiter ? 0 : undefined,
              textAlign: 'left',
              textDecoration: isRecruiter ? 'none' : 'underline',
              overflowWrap: 'anywhere',
            }}
          >
            {isRecruiter ? 'View Resume' : r.resumeName}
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
        isRecruiter ? (
          <Button size="small" onClick={() => void previewRecruiterJobDescription(r)} sx={{ minWidth: 0, px: 0.5 }}>
            View JD
          </Button>
        ) : (
          <Button size="small" variant="outlined" onClick={() => setJdPreview(r)}>View JD</Button>
        )
      ),
    },
    {
      id: 'requestedSchedule',
      label: 'Requested Date & Time',
      render: (r) => (
        <Typography variant="caption" color="text.secondary">
          {formatCandidateSchedule(r)}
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
      label: isEvaluatorAdmin ? 'Evaluation Status' : 'Interview Status',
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
          {isRecruiter && (
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <Button
                size="small"
                disabled={updatingCandidateStatusId === r.id}
                onClick={() => void setCandidateActiveStatus(r)}
                variant={(r.candidateStatus || 'Active') === 'Active' ? 'contained' : 'outlined'}
                color={(r.candidateStatus || 'Active') === 'Active' ? 'success' : 'primary'}
                sx={{ px: 1.25, minWidth: 68, fontSize: '0.72rem', whiteSpace: 'nowrap', textTransform: 'none' }}
              >
                {r.candidateStatus || 'Active'}
              </Button>
            </Box>
          )}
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

  const visibleColumns = isEvaluatorAdmin
    ? evaluatorAdminColumns
    : columns
      .filter(({ id }) => isRecruiter
        ? ['name', 'client', 'location', 'resume', 'jd', 'requestedSchedule', 'evaluator', 'status', 'actions'].includes(id)
        : isAdmin
          ? id !== 'evaluator' && id !== 'candidateExperience'
          : id !== 'location' && id !== 'recruiter' && id !== 'jd' && id !== 'candidateExperience')
      .filter(({ id }) => currentUser?.role !== UserRole.MAIN_ADMIN ||
        !['actions', 'requestedSchedule', 'status'].includes(id))
      .map((column) => isRecruiter && column.id === 'jd' ? { ...column, label: 'JD' } : column);

  const handleExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      const rows = visibleCandidates.map((candidate) => ({
        ...(!isEvaluatorAdmin ? { 'Candidate ID': candidate.id } : {}),
        Candidate: candidate.name,
        Email: candidate.email,
        Phone: candidate.phone,
        Position: candidate.appliedPosition,
        Client: candidate.clientName,
        ...(isMainAdmin ? { Team: candidate.team } : { Department: candidate.department }),
        Location: candidate.location,
        Recruiter: candidate.recruiterName,
        'Primary Skills': candidate.primarySkills,
        'Secondary Skills': candidate.secondarySkills,
        'Required Experience (Years)': candidate.requiredExperienceYears,
        [isEvaluatorAdmin ? 'Evaluation Duration (Minutes)' : 'Interview Duration (Minutes)']:
          candidate.interviewDurationMins,
        Status: toTeAdminCandidateStatus(candidate),
        'Created Date': candidate.createdDate,
      }));
      const pdfRows = isEvaluatorAdmin && format === 'pdf'
        ? visibleCandidates.map((candidate, index) => ({
          ...rows[index],
          'Technical Requirements': [...(candidate.primarySkills || []), ...(candidate.secondarySkills || [])],
          'Assigned Evaluator': candidate.assignedEvaluatorName,
          'Scheduled Date and Time': candidate.scheduledStart
            ? formatDateTime(candidate.scheduledStart, candidate.timeZone || 'Asia/Kolkata')
            : 'Not scheduled',
        }))
        : rows;
      exportRows(
        'Evaluation Request',
        pdfRows,
        format,
        isEvaluatorAdmin ? { structuredPdf: true, pdfOrientation: 'landscape' } : undefined
      );
      showToast(`Exported ${visibleCandidates.length} filtered candidates`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Candidate export failed', 'error');
    }
  };

  return (
    <PageTransition>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          mb: isEvaluatorAdmin ? 2 : 3,
          ...(isEvaluatorAdmin
            ? {
              px: 0.25,
            }
            : {}),
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 700,
              fontSize: { xs: '1.35rem', md: isEvaluatorAdmin ? '1.35rem' : '1.7rem' },
              letterSpacing: isEvaluatorAdmin ? '-0.025em' : undefined,
              lineHeight: 1.25,
              color: 'var(--color-text-primary)',
            }}
          >
            {isEvaluatorAdmin
              ? 'Evaluation Request'
              : isRecruiter
                ? 'Candidate Management'
                : 'Candidate & Technical Requirement Management'}
          </Typography>
          {isEvaluatorAdmin ? (
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mt: 0.5, maxWidth: 560, fontSize: '0.8125rem', lineHeight: 1.4 }}>
              Review candidates, assign evaluators, and manage evaluator change requests.
            </Typography>
          ) : (
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', maxWidth: 560 }}>
              {isRecruiter
                ? 'Register candidates, upload resumes and job descriptions, and submit technical evaluation requests.'
                : isAdmin
                  ? 'Review candidate details submitted by recruiters'
                  : 'Register candidates, analyze required skills, and launch evaluator matching'}
            </Typography>
          )}
        </Box>

        <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
          {isEvaluatorAdmin && (
            <ExportMenu onExport={handleExport} disabled={visibleCandidates.length === 0} />
          )}
          {canRegisterCandidates && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openAddDialog}>
              Add Candidate
            </Button>
          )}
        </Box>
      </Box>

      <Box
        sx={
          isEvaluatorAdmin
            ? {
              width: '100%',
              maxWidth: '100%',
              minWidth: 0,
              '& > .MuiPaper-root': {
                width: '100%',
                maxWidth: '100%',
                border: '1px solid color-mix(in srgb, var(--color-border) 65%, transparent)',
                borderRadius: '10px',
                boxShadow: 'none',
                backgroundColor: 'var(--dk-surface, #fff)',
                overflow: 'hidden',
              },
              '& > .MuiPaper-root > .MuiBox-root:first-of-type': {
                p: '10px 14px !important',
                backgroundColor: 'var(--dk-surface, #fff) !important',
                borderBottom: '1px solid color-mix(in srgb, var(--color-border) 50%, transparent) !important',
                gap: '10px !important',
              },
              '& .MuiTableContainer-root': {
                overflowX: 'hidden !important',
                width: '100%',
                maxWidth: '100%',
              },
              '& table': {
                width: '100% !important',
                minWidth: '0 !important',
                maxWidth: '100%',
                tableLayout: 'fixed',
                borderCollapse: 'separate',
                borderSpacing: 0,
              },
              '& .MuiTableHead .MuiTableCell-root, & .MuiTableBody .MuiTableCell-root': {
                minWidth: '0 !important',
                boxSizing: 'border-box',
              },
              '& .MuiTableHead .MuiTableCell-root': {
                py: '8px !important',
                px: '8px !important',
                fontSize: '0.66rem !important',
                fontWeight: '600 !important',
                letterSpacing: '0.02em',
                textTransform: 'uppercase',
                color: 'var(--color-text-secondary) !important',
                backgroundColor: 'var(--dk-subtle, color-mix(in srgb, var(--color-bg-subtle) 35%, var(--dk-surface, #fff))) !important',
                borderBottom: '1px solid color-mix(in srgb, var(--color-border) 60%, transparent) !important',
                whiteSpace: 'nowrap !important',
                lineHeight: 1.25,
                verticalAlign: 'middle',
              },
              '& .MuiTableBody .MuiTableCell-root': {
                py: '8px !important',
                px: '8px !important',
                verticalAlign: 'middle',
                borderBottom: '1px solid color-mix(in srgb, var(--color-border) 38%, transparent) !important',
                fontSize: '0.8rem',
                overflow: 'hidden',
              },
              // Name | Position | Client | Exp | Skills | Recruiter | Evaluator | Status | Actions | Change Request
              '& .MuiTableCell-root:nth-of-type(1)': { width: '15%' },
              '& .MuiTableCell-root:nth-of-type(2)': { width: '12%' },
              '& .MuiTableCell-root:nth-of-type(3)': { width: '9%' },
              '& .MuiTableCell-root:nth-of-type(4)': { width: '5%' },
              '& .MuiTableCell-root:nth-of-type(5)': { width: '12%' },
              '& .MuiTableCell-root:nth-of-type(6)': { width: '9%' },
              '& .MuiTableCell-root:nth-of-type(7)': { width: '14%' },
              '& .MuiTableCell-root:nth-of-type(8)': { width: '7%' },
              '& .MuiTableCell-root:nth-of-type(9)': { width: '8%' },
              '& .MuiTableCell-root:nth-of-type(10)': { width: '9%' },
              '& .MuiTableHead .MuiTableCell-root:first-of-type, & .MuiTableBody .MuiTableCell-root:first-of-type': {
                pl: '14px !important',
              },
              '& .MuiTableHead .MuiTableCell-root:last-of-type, & .MuiTableBody .MuiTableCell-root:last-of-type': {
                pr: '14px !important',
                pl: '8px !important',
                width: '9% !important',
                maxWidth: '9%',
              },
              '& .MuiTableBody .MuiTableCell-root:nth-of-type(7)': {
                overflow: 'hidden',
              },
              '& .MuiTableBody .MuiTableCell-root:nth-of-type(9)': {
                whiteSpace: 'nowrap',
                overflow: 'visible',
              },
              '& .MuiTableBody .MuiTableCell-root:nth-of-type(10)': {
                whiteSpace: 'nowrap',
                overflow: 'hidden',
              },
              '& .MuiTableBody .MuiTableRow-root': {
                height: 'auto',
                minHeight: 48,
                backgroundColor: 'var(--dk-surface, #fff)',
              },
              '& .MuiTableBody .MuiTableRow-root:nth-of-type(even)': {
                backgroundColor: 'var(--dk-stripe, color-mix(in srgb, var(--color-bg-subtle) 18%, var(--dk-surface, #fff)))',
              },
              '& .MuiTableBody .MuiTableRow-root:hover': {
                backgroundColor: 'var(--dk-hover, color-mix(in srgb, var(--color-bg-subtle) 42%, var(--dk-surface, #fff))) !important',
              },
              '& .MuiOutlinedInput-root': {
                borderRadius: '6px',
                backgroundColor: 'var(--dk-surface, #fff)',
                height: 34,
                fontSize: '0.8rem',
                '& fieldset': {
                  borderColor: 'color-mix(in srgb, var(--color-border) 75%, transparent)',
                },
                '&:hover fieldset': {
                  borderColor: 'var(--color-border)',
                },
              },
              '& .MuiInputLabel-root': {
                fontSize: '0.8rem',
                color: 'var(--color-text-secondary)',
              },
              '& .MuiTablePagination-root': {
                borderTop: '1px solid color-mix(in srgb, var(--color-border) 55%, transparent)',
                backgroundColor: 'var(--dk-surface, #fff)',
                px: 1.5,
                minHeight: 48,
              },
            }
            : undefined
        }
      >
        {isMainAdmin && candidateError && (
          <Alert severity="error" sx={{ mb: 2 }}>Could not load candidates. {candidateError}</Alert>
        )}
        <DataTable
          loading={isMainAdmin && loadingCandidates && !candidates.length}
          emptyTitle={isMainAdmin && !candidates.length
            ? candidateError ? 'Candidates unavailable' : 'No candidates yet'
            : undefined}
          emptyDescription={isMainAdmin && !candidates.length
            ? candidateError ? 'Reload the page to try again.' : 'Candidates submitted by recruiters will appear here.'
            : undefined}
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
          onFilteredRowsChange={isEvaluatorAdmin ? setVisibleCandidates : undefined}
          searchResetKey={isRecruiter ? searchResetKey : undefined}
          searchQuery={isRecruiter ? candidateSearch : undefined}
          onSearchQueryChange={isRecruiter ? setCandidateSearch : undefined}
          toolbarExtras={
            isEvaluatorAdmin ? (
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'nowrap',
                  alignItems: 'center',
                  gap: 1.25,
                  minWidth: 0,
                }}
              >
                <TextField
                  select
                  size="small"
                  label="Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  sx={{ width: 128, flexShrink: 0 }}
                >
                  {['All', 'Pending', 'Assigned', 'Completed'].map((st) => (
                    <MenuItem key={st} value={st}>{st}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Client"
                  value={clientFilter}
                  onChange={(e) => setClientFilter(e.target.value)}
                  sx={{ width: 148, flexShrink: 0 }}
                >
                  <MenuItem value="All">All Clients</MenuItem>
                  {clients.map((cl) => (
                    <MenuItem key={cl.id} value={cl.id}><ClientName name={cl.name} /></MenuItem>
                  ))}
                </TextField>
                <TextField
                  size="small"
                  type="date"
                  label="Calendar"
                  value={calendarDate}
                  onChange={(e) => setCalendarDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ width: 148, flexShrink: 0 }}
                />
                <Tooltip title="Reset filters">
                  <IconButton
                    size="small"
                    aria-label="Reset filters"
                    onClick={() => {
                      setStatusFilter('All');
                      setClientFilter('All');
                      setCalendarDate('');
                    }}
                    sx={{
                      border: '1px solid color-mix(in srgb, var(--color-border) 70%, transparent)',
                      borderRadius: '6px',
                      backgroundColor: 'var(--dk-surface, #fff)',
                      color: 'var(--color-text-secondary)',
                      width: 36,
                      height: 36,
                      flexShrink: 0,
                      '&:hover': {
                        backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 60%, var(--dk-surface, #fff))',
                        color: 'var(--color-text-primary)',
                      },
                    }}
                  >
                    <AutorenewIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                </Tooltip>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
                <TextField
                  select
                  size="small"
                  label="Client"
                  value={clientFilter}
                  onChange={(e) => setClientFilter(e.target.value)}
                  sx={{ minWidth: 180 }}
                >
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
            )
          }
        />
      </Box>

      {/* Resume Preview Dialog - Upstream change */}
      <Dialog
        open={Boolean(resumePreview)}
        onClose={closeResumePreview}
        maxWidth={isRecruiter ? 'md' : 'sm'}
        fullWidth
        aria-labelledby="resume-preview-title"
      >
        <DialogTitle id="resume-preview-title" sx={{ fontWeight: 700 }}>
          {resumePreview?.resumeName}
        </DialogTitle>
        <DialogContent dividers={isRecruiter}>
          {isRecruiter ? (
            resumePreviewLoading ? <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress size={28} /></Box>
              : resumePreviewError ? <Alert severity="error">{resumePreviewError}</Alert>
                : resumePreviewUrl ? <Box component="iframe" title={`${resumePreview?.name || 'Candidate'} resume`} src={`${resumePreviewUrl}#toolbar=1&navpanes=0&scrollbar=1`} sx={{ width: '100%', height: '65vh', border: '1px solid var(--color-border)', borderRadius: 1 }} />
                  : resumePreviewHtml ? <Box sx={{ maxHeight: '65vh', overflowY: 'auto', px: 1, fontSize: '0.9rem', lineHeight: 1.7, color: 'var(--color-text-primary)', '& h1, & h2, & h3': { mt: 2, mb: 1 }, '& p': { my: 1 }, '& ul, & ol': { pl: 3 }, '& table': { borderCollapse: 'collapse', width: '100%' }, '& td, & th': { border: '1px solid var(--color-border)', p: 0.75 } }} dangerouslySetInnerHTML={{ __html: resumePreviewHtml }} />
                    : resumePreview ? <Alert severity="error">The original resume file is missing or unavailable.</Alert> : null
          ) : (
            <>
              {resumePreview?.resumeText && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', mb: 2 }}>{resumePreview.resumeText}</Typography>}
              <Typography variant="body2" color="text.secondary">The original resume file is unavailable for this record.</Typography>
            </>
          )}
        </DialogContent>
        <DialogActions>
          {isRecruiter && <Button onClick={() => resumePreview && void downloadResume(resumePreview)} disabled={!resumePreview || resumePreviewLoading}>Download Resume</Button>}
          <Button onClick={closeResumePreview}>Close</Button>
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

      <Dialog
        open={Boolean(recruiterJdPreview)}
        onClose={closeRecruiterJobDescriptionPreview}
        maxWidth="md"
        fullWidth
        aria-labelledby="recruiter-jd-preview-title"
      >
        <DialogTitle id="recruiter-jd-preview-title" sx={{ fontWeight: 700 }}>
          Job Description — {recruiterJdPreview?.appliedPosition || recruiterJdPreview?.name || 'Candidate'}
        </DialogTitle>
        <DialogContent dividers>
          {recruiterJdPreviewLoading ? (
            <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 180 }} role="status" aria-label="Loading job description">
              <CircularProgress size={28} />
            </Box>
          ) : recruiterJdPreviewError ? (
            <Alert severity="info">{recruiterJdPreviewError}</Alert>
          ) : recruiterJdPreviewUrl ? (
            <Box component="iframe" title="Associated Job Description PDF" src={`${recruiterJdPreviewUrl}#toolbar=1&navpanes=0&scrollbar=1`} sx={{ width: '100%', height: '65vh', border: '1px solid var(--color-border)', borderRadius: 1 }} />
          ) : recruiterJdPreviewHtml ? (
            <Box sx={{ maxHeight: '65vh', overflowY: 'auto', px: 1, fontSize: '0.9rem', lineHeight: 1.7, color: 'var(--color-text-primary)', '& h1, & h2, & h3': { mt: 2, mb: 1 }, '& p': { my: 1 }, '& ul, & ol': { pl: 3 }, '& table': { borderCollapse: 'collapse', width: '100%' }, '& td, & th': { border: '1px solid var(--color-border)', p: 0.75 } }} dangerouslySetInnerHTML={{ __html: recruiterJdPreviewHtml }} />
          ) : recruiterJdPreviewText ? (
            <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.7 }}>
              {recruiterJdPreviewText}
            </Typography>
          ) : (
            <Alert severity="info">No JD content is available for this candidate.</Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => recruiterJdPreview && void downloadRecruiterJobDescription(recruiterJdPreview)}
            disabled={!recruiterJdPreview || recruiterJdPreviewLoading}
          >
            Download JD
          </Button>
          <Button onClick={closeRecruiterJobDescriptionPreview}>Close</Button>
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
                  successMessage={!isRecruiter ? "Resume details extracted. Highlighted candidate fields were populated from the resume and can be edited." : undefined}
                  onFileSelected={(file) => void populateFromResume(file)}
                  onRemove={removeResume}
                />
                {isRecruiter && existingCandidate && (
                  <Alert severity={existingCandidate.candidateStatus === 'Inactive' ? 'warning' : 'info'}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                      {existingCandidate.candidateStatus === 'Inactive'
                        ? 'Inactive Candidate Found – This candidate already exists but is inactive.'
                        : 'Existing Candidate Found – This candidate is already registered in the system.'}
                    </Typography>
                    <Typography variant="body2">
                      {existingCandidate.name} · {existingCandidate.id} · {existingCandidate.email} · {existingCandidate.phone}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Status: {existingCandidate.candidateStatus || 'Active'} · Created: {formatDateTime(existingCandidate.createdDate)}
                      {existingCandidate.lastActivityDate ? ` · Last activity: ${formatDateTime(existingCandidate.lastActivityDate)}` : ''}
                    </Typography>
                    {candidateSubmissions.length > 0 && (
                      <Box sx={{ mt: 1, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                        <Typography variant="caption" sx={{ fontWeight: 800 }}>Previous Submission History</Typography>
                        {candidateSubmissions.map((submission) => (
                          <Typography key={submission.id} variant="caption" sx={{ display: 'block' }}>
                            {submission.jobId} · {submission.jobTitle} · {submission.clientName} · {submission.recruiterName} · {formatDateTime(submission.submittedAt)} · {submission.status}
                          </Typography>
                        ))}
                      </Box>
                    )}
                    {existingCandidate.candidateStatus === 'Inactive' && (
                      <Box sx={{ mt: 1.25, display: 'flex', flexDirection: 'column', gap: 1 }}>
                        <TextField
                          label="Reactivation Reason"
                          value={reactivationReason}
                          onChange={(event) => setReactivationReason(event.target.value)}
                          multiline
                          minRows={2}
                          required
                          helperText={
                            reactivationRequest
                              ? `Request status: ${reactivationRequest.status}${reactivationRequest.decisionAt ? ` · Decision: ${formatDateTime(reactivationRequest.decisionAt)}` : ''}`
                              : 'Required for inactive candidate submission'
                          }
                        />
                      </Box>
                    )}
                  </Alert>
                )}
                {isRecruiter && (
                  activeJobs.length > 0 ? (
                    <>
                      <Autocomplete<JobRecord>
                        options={activeJobs}
                        value={activeJobs.find((job) => job.id === selectedJobId) || null}
                        getOptionLabel={(job) => `${job.jobId} – ${job.jobTitle}`}
                        isOptionEqualToValue={(option, value) => option.id === value.id}
                        onChange={(_, job) => {
                          setSelectedJobId(job?.id || '');
                          if (!job) return;
                          setAppliedPosition(job.jobTitle);
                          setClientId(job.clientId);
                          setLocation(job.jobLocation);
                          setPrimarySkillsText(job.requiredSkills || '');
                          setRequiredExperienceYears(job.experience || '');
                          setJobDescription(job.jobNotes || '');
                        }}
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            label="Select Job / Job ID"
                            required
                            helperText="Search by Job ID or Job Title"
                          />
                        )}
                      />
                      {activeJobs.find((job) => job.id === selectedJobId) && (() => {
                        const selectedJob = activeJobs.find((job) => job.id === selectedJobId)!;
                        return (
                          <Box sx={{ p: 1.5, border: '1px solid var(--color-border)', borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>Selected Job Details</Typography>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1 }}>
                              <Typography variant="body2"><b>Job ID:</b> {selectedJob.jobId}</Typography>
                              <Typography variant="body2"><b>Job Title:</b> {selectedJob.jobTitle}</Typography>
                              <Typography variant="body2"><b>Client:</b> {selectedJob.clientName}</Typography>
                              <Typography variant="body2"><b>Location:</b> {selectedJob.jobLocation}</Typography>
                              <Typography variant="body2"><b>Work Arrangement:</b> {normalizeWorkArrangement(selectedJob.workingLocationType) || 'Not specified'}</Typography>
                              <Typography variant="body2"><b>Experience:</b> {selectedJob.experience || 'Not specified'}</Typography>
                              <Typography variant="body2" sx={{ gridColumn: '1 / -1' }}><b>Required Skills:</b> {selectedJob.requiredSkills || 'Not specified'}</Typography>
                              {selectedJob.jobNotes && (
                                <Typography variant="body2" sx={{ gridColumn: '1 / -1' }}><b>Job Description:</b> {selectedJob.jobNotes}</Typography>
                              )}
                              {selectedJob.jobDescriptionFileName && (
                                <Typography variant="body2" sx={{ gridColumn: '1 / -1' }}><b>JD Document:</b> {selectedJob.jobDescriptionFileName}</Typography>
                              )}
                            </Box>
                          </Box>
                        );
                      })()}
                    </>
                  ) : (
                    <Alert severity="warning">
                      No active jobs are available. Create an active job in Jobs before adding a candidate.
                    </Alert>
                  )
                )}
                {!isRecruiter && (
                  <DocumentUploadSection
                    title="2. Upload Job Description (JD)"
                    documentName="job description"
                    file={jdFile}
                    error={jdError}
                    extractionState={jdExtractionState}
                    successMessage="JD requirements extracted. These values remain separate from candidate information."
                    onFileSelected={(file) => void populateFromJobDescription(file)}
                    onRemove={removeJobDescription}
                  />
                )}
                {!isRecruiter && jdFile && jdExtractionState !== 'processing' && (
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
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{editing ? 'Candidate Information' : isRecruiter ? '3. Candidate Information' : '3. Candidate Information'}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField
                label="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setCandidateTouched((p) => ({ ...p, name: true }))}
                disabled={extractionState === 'processing'}
                required
                error={Boolean(candidateTouched.name && validateCandidateName(name))}
                sx={extractedFieldSx('name')}
                helperText={(candidateTouched.name && validateCandidateName(name)) || (extractionState === 'success' && !name ? 'Not found in resume — enter manually' : undefined)}
              />
              <TextField
                label="Email Address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setCandidateTouched((p) => ({ ...p, email: true }))}
                disabled={extractionState === 'processing'}
                required
                error={Boolean(candidateTouched.email && validateCandidateEmail(email))}
                sx={extractedFieldSx('email')}
                helperText={(candidateTouched.email && validateCandidateEmail(email)) || (extractionState === 'success' && !email ? 'Not found in resume — enter manually' : undefined)}
              />
              <TextField
                fullWidth
                label="Contact Number"
                placeholder="Enter 10-digit mobile number"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  setPhoneNeedsReview(false);
                }}
                onBlur={() => setCandidateTouched((previous) => ({ ...previous, phone: true }))}
                disabled={extractionState === 'processing'}
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                error={Boolean(phone && validateCandidatePhone(phone))}
                sx={phone && validateCandidatePhone(phone) ? undefined : extractedFieldSx('phone')}
                helperText={
                  (phone && validateCandidatePhone(phone)) ||
                  (phoneNeedsReview
                    ? 'Multiple possible mobile numbers found. Review and enter the correct number manually.'
                    : extractionState === 'success' && !phone
                      ? 'Not found in resume — enter manually'
                      : undefined)
                }
              />
              <TextField
                label="Experience (Years)"
                type="number"
                value={requiredExperienceYears}
                onChange={(e) => setRequiredExperienceYears(e.target.value)}
                disabled={extractionState === 'processing'}
                slotProps={{ htmlInput: { min: 0, max: 50, step: 0.5 } }}
                onBlur={() => setCandidateTouched((p) => ({ ...p, experience: true }))}
                error={Boolean(candidateTouched.experience && validateCandidateExperience(String(requiredExperienceYears ?? '')))}
                sx={extractedFieldSx('experience')}
                helperText={(candidateTouched.experience && validateCandidateExperience(String(requiredExperienceYears ?? ''))) || (extractionState === 'success' && !requiredExperienceYears ? 'Not found in resume — enter manually' : undefined)}
              />
              <TextField
                label="Applied Position"
                value={appliedPosition}
                onChange={(e) => setAppliedPosition(e.target.value)}
                onBlur={() => setCandidateTouched((p) => ({ ...p, position: true }))}
                disabled={extractionState === 'processing'}
                required
                error={Boolean(candidateTouched.position && validateAppliedPosition(appliedPosition))}
                sx={extractedFieldSx('position')}
                helperText={(candidateTouched.position && validateAppliedPosition(appliedPosition)) || (extractionState === 'success' && !appliedPosition ? 'Not found in resume — enter manually' : undefined)}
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
              {isMainAdmin ? (
                <TextField select label="Team" value={team} onChange={e => setTeam(e.target.value)}>
                  <MenuItem value="">Unassigned</MenuItem>
                  {[...new Set([...teams, team])].filter(Boolean).map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                </TextField>
              ) : (!isRecruiter || editing) ? (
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
              ) : null}
              <TextField
                label="Location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                onBlur={() => setCandidateTouched((p) => ({ ...p, location: true }))}
                disabled={extractionState === 'processing'}
                error={Boolean(candidateTouched.location && validateCandidateLocation(location))}
                sx={extractedFieldSx('location')}
                helperText={(candidateTouched.location && validateCandidateLocation(location)) || (extractionState === 'success' && !location ? 'Not found in resume — enter manually' : undefined)}
              />
              {isRecruiter && (
                <Autocomplete
                  freeSolo
                  options={CANDIDATE_TIMEZONES}
                  value={candidateTimezone || null}
                  onChange={(_, value) => setCandidateTimezone(value || '')}
                  onInputChange={(_, value) => setCandidateTimezone(value)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Candidate Time Zone"
                      helperText={
                        extractionState === 'success' && candidateTimezone
                          ? `Suggested from resume location: ${candidateTimezone}`
                          : candidateTimezone
                            ? 'Review or change the candidate timezone'
                            : 'Select a standard IANA timezone'
                      }
                    />
                  )}
                />
              )}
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
            {editing && isRecruiter && (
              <Autocomplete<JobRecord>
                options={activeJobs}
                value={activeJobs.find((job) => job.id === selectedJobId) || null}
                getOptionLabel={(job) => `${job.jobId} – ${job.jobTitle}`}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                onChange={(_, job) => {
                  setSelectedJobId(job?.id || '');
                  if (!job) return;
                  setAppliedPosition(job.jobTitle);
                  setClientId(job.clientId);
                  setLocation(job.jobLocation);
                  setPrimarySkillsText(job.requiredSkills || '');
                  setRequiredExperienceYears(job.experience || '');
                  setJobDescription(job.jobNotes || '');
                }}
                renderOption={(props, job) => (
                  <li {...props} key={job.id}>
                    {job.jobId} – {job.jobTitle}{job.clientName ? ` – ${job.clientName}` : ''}
                  </li>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Select Job / Job ID *"
                    required
                    helperText="Search by Job ID or Job Title"
                  />
                )}
              />
            )}

          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, flexWrap: 'wrap', gap: 1 }}>
            {formError && (
              <Typography variant="caption" color="error" sx={{ flexBasis: '100%', textAlign: 'right' }}>
                {formError}
              </Typography>
            )}
            <Button onClick={() => setFormOpen(false)} disabled={submitting}>Cancel</Button>
            <Button
              type="submit"
              variant="contained"
              onClick={() => {
                if (import.meta.env.DEV) console.debug('[candidate-form] Create Candidate button clicked');
              }}
              disabled={submitting || (!editing && (extractionState === 'processing' || jdExtractionState === 'processing'))}
            >
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Candidate'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {isEvaluatorAdmin && (
        <TeAdminCandidateDetailsDrawer
          open={Boolean(detailsCandidate)}
          candidate={detailsCandidate}
          onClose={() => setDetailsCandidate(null)}
        />
      )}

      {isEvaluatorAdmin && (
        <TeAdminEvaluatorSwitchDialog
          open={Boolean(selectedSwitchRequest)}
          request={selectedSwitchRequest}
          evaluators={evaluatorPool}
          switchHistory={switchHistory}
          onClose={() => setSelectedSwitchRequest(null)}
          onResolved={async () => {
            await loadData();
          }}
        />
      )}
    </PageTransition>
  );
};

