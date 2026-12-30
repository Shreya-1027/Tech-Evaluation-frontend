import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, MenuItem, Paper, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { jobsApi, clientsApi } from '../services/apiClient';
import { ClientDto, JobRecord, UserRole } from '../types';
import { formatDateTime } from '../utils/formatters';
import { extractJobDetails, normalizeWorkArrangement } from '../utils/jobDescriptionExtraction';
import {
  normalizeSkills,
  validateExperience,
  validateJobForm,
  validateJobLocation,
  validateJobNotes,
  validateJobTitle,
  validateRequiredSkills,
} from '../utils/jobValidation';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const fileToDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error('Unable to read the JD file.'));
  reader.readAsDataURL(file);
});

const emptyJob = {
  jobTitle: '', clientId: '', clientName: '', jobDescriptionFileName: '',
  jobDescriptionBase64: '', jobLocation: '', workingLocationType: '' as JobRecord['workingLocationType'],
  jobDescriptionText: '',
  officeLocationName: '', experience: '', employmentType: 'Full-Time', requiredSkills: '',
  vacancies: 0, jobNotes: '', status: 'Active' as JobRecord['status'], disclosed: false,
  jobShift: '' as JobRecord['jobShift'], shiftStartTime: '', shiftEndTime: '',
  timeZone: '', workingDays: '', weeklyOff: '',
  extractedFields: {} as Record<string, 'extracted' | 'manual'>,
};

export const JobsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [clientFilter, setClientFilter] = useState('All');
  const [fromDateTime, setFromDateTime] = useState('');
  const [toDateTime, setToDateTime] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<JobRecord | null>(null);
  const [viewing, setViewing] = useState<JobRecord | null>(null);
  const [form, setForm] = useState(emptyJob);
  const [error, setError] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [previewJobId, setPreviewJobId] = useState('');
  const [jdPreviewUrl, setJdPreviewUrl] = useState('');
  const [jdPreviewHtml, setJdPreviewHtml] = useState('');
  const [jdPreviewError, setJdPreviewError] = useState('');
  const [jdPreviewLoading, setJdPreviewLoading] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setJdPreviewUrl('');
    setJdPreviewHtml('');
    setJdPreviewError('');
    if (!viewing) return;

    setJdPreviewLoading(true);
    void (async () => {
      try {
        // Use the selected list record when it already carries the uploaded file. Some
        // demo/API list endpoints do not support or return a full /jobs/{id} record.
        let job = viewing;
        if (!job.jobDescriptionBase64) {
          const result = await jobsApi.get(viewing.id);
          if (!result?.job || result.job.id !== viewing.id) {
            throw new Error('The full job record could not be retrieved for this preview.');
          }
          job = result.job;
          if (active) setViewing(job);
        }
        const fileReference = job.jobDescriptionBase64?.trim();
        if (!fileReference) throw new Error('The original JD file is missing from this job record.');
        const extension = job.jobDescriptionFileName.toLowerCase().split('.').pop();
        if (extension !== 'pdf' && extension !== 'docx') {
          throw new Error('This JD file type cannot be previewed. Upload a PDF or DOCX file.');
        }
        let blob: Blob;
        if (/^(data:|blob:|https?:\/\/)/i.test(fileReference)) {
          const response = await fetch(fileReference);
          if (!response.ok) throw new Error(`Unable to read the uploaded JD file (HTTP ${response.status}).`);
          blob = await response.blob();
        } else {
          // Older records may store the base64 payload without a data URL prefix.
          try {
            const binary = atob(fileReference.replace(/\s/g, ''));
            const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
            blob = new Blob([bytes]);
          } catch {
            throw new Error('The stored JD file reference is invalid.');
          }
        }
        if (!blob.size) throw new Error('The uploaded JD file is empty or unavailable.');
        if (extension === 'pdf') {
          const header = await blob.slice(0, 1024).text();
          if (!header.includes('%PDF-')) throw new Error('The uploaded PDF is invalid or corrupted.');
          if (!active) return;
          objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
          setJdPreviewUrl(objectUrl);
        } else {
          const prefix = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
          if (!(prefix[0] === 0x50 && prefix[1] === 0x4b && prefix[2] === 0x03 && prefix[3] === 0x04)) {
            throw new Error('The uploaded DOCX file is invalid or corrupted.');
          }
          const mammoth = await import('mammoth/mammoth.browser');
          const result = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
          if (!result.value.trim()) throw new Error('No readable document content was found in the uploaded DOCX.');
          if (active) setJdPreviewHtml(result.value);
        }
      } catch (err) {
        if (active) setJdPreviewError(err instanceof Error ? err.message : 'Unable to preview the uploaded JD file.');
      } finally {
        if (active) setJdPreviewLoading(false);
      }
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [viewing?.id]);

  const openView = (job: JobRecord) => setViewing(job);

  const load = async () => {
    try {
      const [jobResult, clientResult] = await Promise.all([jobsApi.list(), clientsApi.list()]);
      setJobs(jobResult.jobs.filter((job) => job.recruiterId === currentUser?.id));
      setClients(clientResult.clients);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load jobs', 'error');
    }
  };

  useEffect(() => { if (currentUser?.role === UserRole.RECRUITER) void load(); }, [currentUser?.id]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const fromTimestamp = fromDateTime ? new Date(fromDateTime).getTime() : null;
    const toTimestamp = toDateTime ? new Date(toDateTime).getTime() : null;
    return jobs.filter((job) => {
      const createdTimestamp = Date.parse(job.createdAt);
      if (statusFilter !== 'All' && job.status !== statusFilter) return false;
      if (clientFilter !== 'All' && job.clientId !== clientFilter) return false;
      if (fromTimestamp !== null && (!Number.isFinite(createdTimestamp) || createdTimestamp < fromTimestamp)) return false;
      if (toTimestamp !== null && (!Number.isFinite(createdTimestamp) || createdTimestamp > toTimestamp)) return false;
      return !query || [job.jobId, job.jobTitle, job.clientName].some((value) =>
        value?.toLowerCase().includes(query)
      );
    });
  }, [jobs, search, statusFilter, clientFilter, fromDateTime, toDateTime]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyJob });
    setPreviewJobId('');
    setError('');
    setOpen(true);
  };

  const openEdit = (job: JobRecord) => {
    setEditing(job);
    setPreviewJobId(job.jobId);
    setForm({
      jobTitle: job.jobTitle, clientId: job.clientId, clientName: job.clientName,
      jobDescriptionFileName: job.jobDescriptionFileName, jobDescriptionBase64: job.jobDescriptionBase64 || '',
      jobDescriptionText: job.jobDescriptionText || '',
      jobLocation: job.jobLocation, workingLocationType: normalizeWorkArrangement(job.workingLocationType),
      officeLocationName: job.officeLocationName || '', experience: job.experience || '',
      employmentType: job.employmentType || 'Full-Time', requiredSkills: job.requiredSkills || '',
      vacancies: job.vacancies || 1, jobNotes: job.jobNotes || '', status: job.status, disclosed: job.disclosed,
      jobShift: job.jobShift || '', shiftStartTime: job.shiftStartTime || '',
      shiftEndTime: job.shiftEndTime || '', timeZone: job.timeZone || '',
      workingDays: job.workingDays || '', weeklyOff: job.weeklyOff || '',
      extractedFields: job.extractedFields || {},
    });
    setError('');
    setOpen(true);
  };

  const uploadJD = async (file?: File) => {
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name)) { setError('Upload a PDF or DOCX file.'); return; }
    if (file.size > 10 * 1024 * 1024) { setError('JD must be 10 MB or smaller.'); return; }
    setExtracting(true);
    setError('');
    try {
      let text = '';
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
        text = pages.join('\n');
      } else {
        const mammoth = await import('mammoth/mammoth.browser');
        const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
        text = result.value;
      }
      const dataUrl = await fileToDataUrl(file);

      const extracted = extractJobDetails(text);
      const matches = clients.filter((client) => {
        const extractedName = extracted.clientName.toLowerCase();
        const masterName = client.name.toLowerCase();
        return extractedName && (masterName.includes(extractedName) || extractedName.includes(masterName));
      });

      if (!previewJobId) {
        const year = new Date().getFullYear();
        const numbers = jobs
          .map((job) => /^JOB-(\d{4})-(\d{4})$/.exec(job.jobId))
          .filter((match): match is RegExpExecArray => Boolean(match))
          .map((match) => Number(match[2]));
        const nextNumber = (numbers.length ? Math.max(...numbers) : 0) + 1;
        setPreviewJobId(`JOB-${year}-${String(nextNumber).padStart(4, '0')}`);
      }

      setForm((current) => {
        const extractedFields = { ...current.extractedFields };
        const apply = (field: string, value: string) => {
          if (value) extractedFields[field] = 'extracted';
        };
        apply('jobTitle', extracted.jobTitle);
        apply('jobLocation', extracted.jobLocation);
        apply('workingLocationType', extracted.workingLocationType);
        apply('officeLocationName', extracted.officeLocationName);
        apply('experience', extracted.experience);
        apply('employmentType', extracted.employmentType);
        apply('vacancies', extracted.vacancies ? String(extracted.vacancies) : '');
        apply('requiredSkills', extracted.requiredSkills);
        apply('clientName', matches.length === 1 ? matches[0].name : '');
        return {
          ...current,
          jobDescriptionFileName: file.name,
          jobDescriptionBase64: dataUrl,
          jobDescriptionText: text,
          jobTitle: extracted.jobTitle || current.jobTitle,
          jobLocation: extracted.jobLocation || current.jobLocation,
          workingLocationType: extracted.workingLocationType || current.workingLocationType,
          officeLocationName: extracted.officeLocationName || current.officeLocationName,
          experience: extracted.experience || current.experience,
          employmentType: extracted.employmentType || current.employmentType,
          vacancies: extracted.vacancies ?? current.vacancies,
          requiredSkills: extracted.requiredSkills || current.requiredSkills,
          clientId: matches.length === 1 ? matches[0].id : current.clientId,
          clientName: matches.length === 1 ? matches[0].name : extracted.clientName || current.clientName,
          extractedFields,
        };
      });
      if (matches.length > 1) setError(`Multiple clients match "${extracted.clientName}". Please select the correct Client Master record.`);
      else if (!matches.length && extracted.clientName) setError(`No Client Master match found for "${extracted.clientName}". Select an existing client.`);
      else if (!text.trim()) setError('No readable text was found in the JD. Enter shift details manually.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract information from the JD.');
    } finally {
      setExtracting(false);
    }
  };

  const formErrors = validateJobForm({
    jobTitle: form.jobTitle,
    clientId: form.clientId,
    jobLocation: form.jobLocation,
    experience: form.experience,
    requiredSkills: form.requiredSkills,
    jobDescriptionText: form.jobNotes,
  });

  const save = async () => {
    setTouched({
      jobTitle: true,
      clientId: true,
      jobLocation: true,
      experience: true,
      requiredSkills: true,
      jobDescriptionText: true,
    });
    if (!editing && (!form.jobDescriptionFileName || !previewJobId)) {
      setError('Upload and successfully process a JD before creating the job.');
      return;
    }
    if (Object.keys(formErrors).length > 0) {
      setError('Please fix the highlighted validation errors before saving.');
      return;
    }
    const selectedClient = clients.find((client) => client.id === form.clientId);
    const payload = {
      ...form,
      workingLocationType: normalizeWorkArrangement(form.workingLocationType),
      jobId: editing?.jobId || previewJobId || undefined,
      jobTitle: form.jobTitle.trim(),
      clientName: selectedClient?.name || form.clientName,
      jobLocation: form.jobLocation.trim(),
      officeLocationName: form.officeLocationName.trim(),
      requiredSkills: normalizeSkills(form.requiredSkills),
      jobDescriptionText: form.jobNotes.trim(),
    };
    setSaving(true);
    try {
      if (editing) await jobsApi.update(editing.id, payload);
      else await jobsApi.create(payload);
      setOpen(false);
      showToast(editing ? 'Job updated' : 'Job created', 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save job.');
    } finally {
      setSaving(false);
    }
  };

  const markManual = (field: string, patch: Partial<typeof form>) => {
    setForm((current) => ({
      ...current,
      ...patch,
      extractedFields: { ...current.extractedFields, [field]: 'manual' },
    }));
  };

  const setStatus = async (job: JobRecord, status: JobRecord['status']) => {
    await jobsApi.update(job.id, { status });
    showToast(`Job marked ${status}`, 'success');
    await load();
  };

  const downloadJD = (job: JobRecord) => {
    if (!job.jobDescriptionBase64) { showToast('No JD document is attached.', 'error'); return; }
    const link = document.createElement('a');
    link.href = job.jobDescriptionBase64;
    link.download = job.jobDescriptionFileName || 'job-description.pdf';
    link.click();
  };

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Box><Typography variant="h5" sx={{ fontWeight: 800 }}>Jobs</Typography><Typography color="text.secondary">Create and manage recruiter job openings</Typography></Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>Create Job</Button>
      </Box>
      <Paper sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <TextField size="small" label="Search" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: 220 }} />
        <TextField select size="small" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 150 }}>
          {['All', 'Active', 'Inactive'].map((status) => <MenuItem key={status} value={status}>{status}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Client" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} sx={{ minWidth: 180 }}>
          <MenuItem value="All">All clients</MenuItem>
          {clients.map((client) => <MenuItem key={client.id} value={client.id}>{client.name}</MenuItem>)}
        </TextField>
        <TextField
          type="datetime-local"
          size="small"
          label="From Date & Time"
          value={fromDateTime}
          onChange={(event) => setFromDateTime(event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
          sx={{ minWidth: 205 }}
        />
        <TextField
          type="datetime-local"
          size="small"
          label="To Date & Time"
          value={toDateTime}
          onChange={(event) => setToDateTime(event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
          sx={{ minWidth: 205 }}
        />
        <Tooltip title="Clear filters">
          <IconButton
            size="small"
            aria-label="Clear filters"
            onClick={() => {
              setSearch('');
              setStatusFilter('All');
              setClientFilter('All');
              setFromDateTime('');
              setToDateTime('');
            }}
            sx={{ border: '1px solid var(--color-border)', borderRadius: '50%', width: 36, height: 36 }}
          >
            <AutorenewIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Paper>
      <Paper sx={{ overflowX: 'auto' }}>
        <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', minWidth: 1050 }}>
          <Box component="thead"><Box component="tr">
            {['Job ID', 'Job Title', 'Client', 'Location', 'Working Location', 'Created', 'Status', 'Actions'].map((head) =>
              <Box component="th" key={head} sx={{ textAlign: 'left', p: 1.5, borderBottom: '1px solid var(--color-border)', fontSize: '0.78rem' }}>{head}</Box>)}
          </Box></Box>
          <Box component="tbody">{filtered.map((job) => (
            <Box component="tr" key={job.id}>
              <Box component="td" sx={{ p: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{job.jobId}</Typography>
                  <Tooltip title="Copy Job ID"><IconButton size="small" onClick={() => void navigator.clipboard.writeText(job.jobId)}><ContentCopyOutlinedIcon fontSize="small" /></IconButton></Tooltip>
                </Box>
              </Box>
              <Box component="td" sx={{ p: 1.5 }}>{job.jobTitle}</Box>
              <Box component="td" sx={{ p: 1.5 }}>{job.clientName}</Box>
              <Box component="td" sx={{ p: 1.5 }}>{job.jobLocation}</Box>
              <Box component="td" sx={{ p: 1.5 }}>{normalizeWorkArrangement(job.workingLocationType) || 'Not specified'}</Box>
              <Box component="td" sx={{ p: 1.5 }}>{formatDateTime(job.createdAt)}</Box>
              <Box component="td" sx={{ p: 1.5 }}><Chip size="small" label={job.status} color={job.status === 'Active' ? 'success' : 'default'} /></Box>
              <Box component="td" sx={{ p: 1.5 }}>
                <Stack direction="row" spacing={0.5}>
                  <Tooltip title="View"><IconButton size="small" onClick={() => openView(job)}><VisibilityOutlinedIcon fontSize="small" /></IconButton></Tooltip>
                  <Tooltip title="Edit"><IconButton size="small" onClick={() => openEdit(job)}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>
                  <Button size="small" onClick={() => void setStatus(job, job.status === 'Active' ? 'Inactive' : 'Active')}>
                    {job.status === 'Active' ? 'Deactivate' : 'Activate'}
                  </Button>
                </Stack>
              </Box>
            </Box>
          ))}</Box>
        </Box>
        {filtered.length === 0 && <Typography sx={{ p: 3, textAlign: 'center' }} color="text.secondary">No jobs found</Typography>}
      </Paper>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>{editing ? 'Edit Job' : 'Create Job'}</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: '12px !important' }}>
          {error && <Alert severity="error">{error}</Alert>}
          <Box sx={{ p: 1.5, border: '1px solid var(--color-border)', borderRadius: 2 }}>
            <input hidden id="job-jd-upload" type="file" accept=".pdf,.docx" onChange={(e) => uploadJD(e.target.files?.[0])} />
            <label htmlFor="job-jd-upload"><Button component="span" startIcon={<CloudUploadOutlinedIcon />} disabled={extracting}>{extracting ? 'Processing JD...' : 'Upload JD'}</Button></label>
            {form.jobDescriptionFileName && <Typography variant="body2" sx={{ mt: 1 }}>{form.jobDescriptionFileName}</Typography>}
          </Box>
          {extracting && <Alert severity="info">Reading and extracting JD details...</Alert>}
          <TextField
            label="Job ID"
            value={editing?.jobId || previewJobId || 'Upload JD to generate'}
            disabled
            helperText={previewJobId ? 'Generated automatically after JD processing' : 'Not generated until JD is processed'}
          />
          <TextField
            label="Job Title"
            value={form.jobTitle}
            onChange={(e) => markManual('jobTitle', { jobTitle: e.target.value })}
            onBlur={() => setTouched((prev) => ({ ...prev, jobTitle: true }))}
            required
            error={Boolean(touched.jobTitle && formErrors.jobTitle)}
            helperText={(touched.jobTitle && formErrors.jobTitle) || (form.extractedFields.jobTitle === 'extracted' ? 'Extracted from JD — review' : form.jobTitle ? 'Manually entered' : 'Missing — manual review required')}
          />
          <TextField select label="Client Name" value={form.clientId} onChange={(e) => {
            markManual('clientName', { clientId: e.target.value, clientName: clients.find((client) => client.id === e.target.value)?.name || '' });
          }} onBlur={() => setTouched((prev) => ({ ...prev, clientId: true }))} required
            error={Boolean(touched.clientId && formErrors.clientId)}
            helperText={(touched.clientId && formErrors.clientId) || (form.extractedFields.clientName === 'extracted' ? 'Matched to Client Master — review' : form.clientId ? 'Manual selection — existing Client Master record' : 'Missing — select a Client Master record')}
          >
            {clients.filter((client) => client.active).map((client) => <MenuItem key={client.id} value={client.id}>{client.name}</MenuItem>)}
          </TextField>
          <TextField
            label="Job Location"
            value={form.jobLocation}
            onChange={(e) => markManual('jobLocation', { jobLocation: e.target.value })}
            onBlur={() => setTouched((prev) => ({ ...prev, jobLocation: true }))}
            required
            error={Boolean(touched.jobLocation && formErrors.jobLocation)}
            helperText={(touched.jobLocation && formErrors.jobLocation) || (form.extractedFields.jobLocation === 'extracted' ? 'Extracted from JD — review' : form.jobLocation ? 'Manually entered' : 'Missing — manual review required')}
          />
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            <TextField
              label="Experience"
              value={form.experience}
              onChange={(e) => markManual('experience', { experience: e.target.value })}
              onBlur={() => setTouched((prev) => ({ ...prev, experience: true }))}
              error={Boolean(touched.experience && formErrors.experience)}
              helperText={(touched.experience && formErrors.experience) || (form.extractedFields.experience === 'extracted' ? 'Extracted from JD — review' : form.experience ? 'Manually entered' : 'Missing — manual review required')}
            />
            <TextField select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as JobRecord['status'] })}>
              <MenuItem value="Active">Active</MenuItem><MenuItem value="Inactive">Inactive</MenuItem>
            </TextField>
          </Box>
          <TextField
            label="Required Skills"
            value={form.requiredSkills}
            onChange={(e) => markManual('requiredSkills', { requiredSkills: e.target.value })}
            onBlur={() => setTouched((prev) => ({ ...prev, requiredSkills: true }))}
            required
            error={Boolean(touched.requiredSkills && formErrors.requiredSkills)}
            helperText={(touched.requiredSkills && formErrors.requiredSkills) || (form.extractedFields.requiredSkills === 'extracted' ? 'Extracted from JD — review' : form.requiredSkills ? 'Manually entered' : 'Missing — manual review required')}
          />
          <TextField
            label="Job Notes"
            value={form.jobNotes}
            onChange={(e) => setForm({ ...form, jobNotes: e.target.value })}
            onBlur={() => setTouched((prev) => ({ ...prev, jobDescriptionText: true }))}
            error={Boolean(touched.jobDescriptionText && formErrors.jobDescriptionText)}
            helperText={(touched.jobDescriptionText && formErrors.jobDescriptionText) || undefined}
            multiline
            minRows={2}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="contained" disabled={saving || Object.keys(formErrors).length > 0} onClick={() => void save()}>{editing ? 'Save Changes' : 'Create Job'}</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(viewing)} onClose={() => setViewing(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>{viewing?.jobTitle}</DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {viewing && <>
            <Typography><b>Job ID:</b> {viewing.jobId}</Typography>
            <Typography><b>Client:</b> {viewing.clientName}</Typography>
            <Typography><b>Location:</b> {viewing.jobLocation}</Typography>
            <Typography><b>Work Arrangement:</b> {normalizeWorkArrangement(viewing.workingLocationType) || 'Not specified'}</Typography>
            {viewing.officeLocationName && <Typography><b>Office:</b> {viewing.officeLocationName}</Typography>}
            {viewing.timeZone && <Typography><b>Time Zone:</b> {viewing.timeZone}</Typography>}
            <Typography><b>Status:</b> {viewing.status}</Typography>
            <Box sx={{ mt: 1, pt: 1, borderTop: '1px solid var(--color-border)' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>Job Description</Typography>
              {jdPreviewLoading ? <Typography color="text.secondary">Loading uploaded JD…</Typography>
                : jdPreviewError ? <Alert severity="error">{jdPreviewError}</Alert>
                  : jdPreviewUrl ? <Box component="iframe" title="Uploaded Job Description PDF" src={`${jdPreviewUrl}#toolbar=1&navpanes=0&scrollbar=1`} sx={{ width: '100%', height: '55vh', border: '1px solid var(--color-border)', borderRadius: 1 }} />
                    : jdPreviewHtml ? <Box sx={{ maxHeight: '55vh', overflowY: 'auto', pr: 1, fontSize: '0.875rem', lineHeight: 1.7, color: 'var(--color-text-primary)', '& h1, & h2, & h3': { mt: 2, mb: 1 }, '& p': { my: 1 }, '& ul, & ol': { pl: 3 }, '& table': { borderCollapse: 'collapse', width: '100%' }, '& td, & th': { border: '1px solid var(--color-border)', p: 0.75 } }} dangerouslySetInnerHTML={{ __html: jdPreviewHtml }} />
                      : <Alert severity="error">The original JD file is missing from this job record.</Alert>}
            </Box>
          </>}
        </DialogContent>
        <DialogActions><Button startIcon={<DownloadOutlinedIcon />} onClick={() => viewing && downloadJD(viewing)} disabled={!viewing?.jobDescriptionBase64}>Download JD</Button><Button onClick={() => setViewing(null)}>Close</Button></DialogActions>
      </Dialog>
    </Box>
  );
};
