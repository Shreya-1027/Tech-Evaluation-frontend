import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { FileUploadField } from '../../components/FileUploadField';
import { candidatesApi, clientsApi } from '../../services/apiClient';
import { CandidateDto, ClientDto, MarketType, UserRole } from '../../types';

export const CandidatesPage: React.FC = () => {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === UserRole.MAIN_ADMIN || currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [clientFilter, setClientFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Add / Edit Candidate Dialog
  const [formOpen, setFormOpen] = useState(false);
  const [resumePreview, setResumePreview] = useState<CandidateDto | null>(null);
  const [editing, setEditing] = useState<CandidateDto | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [appliedPosition, setAppliedPosition] = useState('');
  const [clientId, setClientId] = useState('');
  const [primarySkillsText, setPrimarySkillsText] = useState('');
  const [secondarySkillsText, setSecondarySkillsText] = useState('');
  const [requiredExperienceYears, setRequiredExperienceYears] = useState(5);
  const [interviewDurationMins, setInterviewDurationMins] = useState(60);
  const [preferredDate, setPreferredDate] = useState('2026-12-12');
  const [preferredTime, setPreferredTime] = useState('10:00');
  const [jobDescription, setJobDescription] = useState('');
  const [resumeName, setResumeName] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [location, setLocation] = useState('');
  const [market, setMarket] = useState<MarketType>('Domestic');
  const [formError, setFormError] = useState('');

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
      return true;
    });
  }, [candidates, clientFilter, isAdmin, statusFilter]);

  const openAddDialog = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setPhone('+91 98100 00000');
    setAppliedPosition('');
    setClientId(clients.find((c) => c.active)?.id || clients[0]?.id || '');
    setPrimarySkillsText('Python, FastAPI');
    setSecondarySkillsText('PostgreSQL, Docker');
    setRequiredExperienceYears(5);
    setInterviewDurationMins(60);
    setPreferredDate('2026-12-12');
    setPreferredTime('10:00');
    setJobDescription('');
    setResumeName('');
    setResumeFile(null);
    setLocation('');
    setMarket('Domestic');
    setFormError('');
    setFormOpen(true);
  };

  const openEditDialog = (c: CandidateDto) => {
    setEditing(c);
    setName(c.name);
    setEmail(c.email);
    setPhone(c.phone);
    setAppliedPosition(c.appliedPosition);
    setClientId(c.clientId);
    setPrimarySkillsText(c.primarySkills.join(', '));
    setSecondarySkillsText(c.secondarySkills.join(', '));
    setRequiredExperienceYears(c.requiredExperienceYears);
    setInterviewDurationMins(c.interviewDurationMins);
    setPreferredDate(c.preferredDate || '2026-12-12');
    setPreferredTime(c.preferredTime || '10:00');
    setJobDescription(c.jobDescription || '');
    setResumeName(c.resumeName || '');
    setResumeFile(null);
    setLocation(c.location);
    setMarket(c.market);
    setFormError('');
    setFormOpen(true);
  };

  const downloadResume = async (candidate: CandidateDto) => {
    try {
      const file = await candidatesApi.resume(candidate.id);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = candidate.resumeName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to download resume.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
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
          interviewDurationMins: Number(interviewDurationMins),
          preferredDate,
          preferredTime,
          jobDescription,
          location: location.trim(),
          resumeBase64,
          resumeName,
          primarySkills,
          secondarySkills,
        });
        showToast(`Updated candidate ${name.trim()}`, 'success');
      } else {
        const created = await candidatesApi.create({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          appliedPosition: appliedPosition.trim(),
          clientId,
          market,
          requiredExperienceYears: Number(requiredExperienceYears),
          interviewDurationMins: Number(interviewDurationMins),
          preferredDate,
          preferredTime,
          jobDescription,
          location: location.trim(),
          resumeBase64,
          resumeName,
          primarySkills,
          secondarySkills,
          createInterviewRequest: true,
        });
        showToast(`Registered ${created.candidate.name} — ready for evaluator matching`, 'success');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save candidate.');
    }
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
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.name}</Typography>
          <Typography variant="caption" color="text.secondary">{r.appliedPosition}</Typography>
        </Box>
      ),
    },
    {
      id: 'client',
      label: 'Client Name',
      sortable: true,
      sortValue: (r) => r.clientName,
      render: (r) => <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.clientName}</Typography>,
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
      id: 'jd',
      label: 'Job Description',
      minWidth: 230,
      render: (r) => (
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {r.jobDescription || '?'}
        </Typography>
      ),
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
      render: (r) => r.resumeName ? (
        <Button
          size="small"
          onClick={() => {
            if (r.hasResumeFile) {
              void downloadResume(r);
            } else {
              setResumePreview(r);
            }
          }}
          sx={{ p: 0, textAlign: 'left', textDecoration: 'underline', overflowWrap: 'anywhere' }}
        >
          {r.resumeName}
        </Button>
      ) : (
        <Typography variant="caption" color="text.secondary">No resume</Typography>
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
      render: (r) => <StatusBadge status={r.evaluationStatus} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Edit candidate">
            <IconButton size="small" onClick={() => openEditDialog(r)}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {!isAdmin && <Button
            size="small"
            variant="contained"
            startIcon={<AutoAwesomeOutlinedIcon fontSize="small" />}
            onClick={() => navigate(`/matching?candidateId=${r.id}`)}
          >
            Match
          </Button>}
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Candidate & Technical Requirement Management
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {isAdmin ? 'Review candidate details submitted by recruiters' : 'Register candidates, analyze required skills, and launch evaluator matching'}
          </Typography>
        </Box>
        {currentUser?.role === UserRole.RECRUITER && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAddDialog}>
            Add Candidate
          </Button>
        )}
      </Box>

      <DataTable
        rows={filteredCandidates}
        columns={columns.filter(({ id }) => isAdmin
          ? id !== 'evaluator' && id !== 'status'
          : id !== 'location' && id !== 'recruiter' && id !== 'jd')}
        getRowId={(r) => r.id}
        searchPlaceholder="Search candidate, client, position, or skillset..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.clientName.toLowerCase().includes(q) ||
          r.appliedPosition.toLowerCase().includes(q) ||
          (isAdmin && [r.location, r.recruiterName, r.jobDescription, r.resumeName].some((value) => value?.toLowerCase().includes(q))) ||
          [...r.primarySkills, ...r.secondarySkills].some((s) => s.toLowerCase().includes(q))
        }
        toolbarExtras={
          <Box sx={{ display: 'flex', gap: 1.25 }}>
            <TextField select size="small" label="Client" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} sx={{ minWidth: 180 }}>
              <MenuItem value="All">All Clients</MenuItem>
              {clients.map((cl) => (
                <MenuItem key={cl.id} value={cl.id}>{cl.name}</MenuItem>
              ))}
            </TextField>
            {!isAdmin && <TextField select size="small" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 170 }}>
              {['All', 'Evaluation Requested', 'Pending Assignment', 'Scheduled', 'In Progress', 'Completed', 'Cancelled'].map((st) => (
                <MenuItem key={st} value={st}>{st}</MenuItem>
              ))}
            </TextField>}
          </Box>
        }
      />

      <Dialog open={Boolean(resumePreview)} onClose={() => setResumePreview(null)} maxWidth="sm" fullWidth aria-labelledby="resume-preview-title">
        <DialogTitle id="resume-preview-title">{resumePreview?.resumeName}</DialogTitle>
        <DialogContent>
          {resumePreview?.resumeText && (
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', mb: 2 }}>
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

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>{editing ? 'Edit Candidate' : 'Register Candidate for Technical Interview'}</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: '12px !important' }}>
            {formError && (
              <Typography variant="caption" color="error" sx={{ fontWeight: 700 }}>
                {formError}
              </Typography>
            )}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Candidate Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <TextField label="Contact Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <TextField select label="Client" value={clientId} onChange={(e) => setClientId(e.target.value)} required>
                {clients.filter((c) => c.active || c.id === clientId).map((cl) => (
                  <MenuItem key={cl.id} value={cl.id}>{cl.name}</MenuItem>
                ))}
              </TextField>
            </Box>

            <TextField label="Location" value={location} onChange={(e) => setLocation(e.target.value)} />
            {isAdmin && editing && <TextField label="Recruiter" value={editing.recruiterName || ''} slotProps={{ input: { readOnly: true } }} />}
            <TextField label="Job Position" value={appliedPosition} onChange={(e) => setAppliedPosition(e.target.value)} required />

            <TextField
              label="Primary Technical Skills (comma-separated)"
              value={primarySkillsText}
              onChange={(e) => setPrimarySkillsText(e.target.value)}
              required
            />
            <TextField
              label="Secondary Technical Skills (comma-separated)"
              value={secondarySkillsText}
              onChange={(e) => setSecondarySkillsText(e.target.value)}
            />

            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1.5 }}>
              <TextField
                label="Req. Exp (Yrs)"
                type="number"
                value={requiredExperienceYears}
                onChange={(e) => setRequiredExperienceYears(Number(e.target.value))}
                slotProps={{ htmlInput: { min: 0, max: 30, step: 0.5 } }}
              />
              <TextField
                select
                label="Duration"
                value={interviewDurationMins}
                onChange={(e) => setInterviewDurationMins(Number(e.target.value))}
              >
                {[30, 45, 60, 90].map((m) => (
                  <MenuItem key={m} value={m}>{m}m</MenuItem>
                ))}
              </TextField>
              <TextField
                label="Pref. Date"
                type="date"
                slotProps={{ inputLabel: { shrink: true } }}
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
              />
              <TextField
                label="Pref. Time"
                type="time"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
              />
            </Box>

            <TextField
              label="Job Description"
              multiline
              minRows={2}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
            />

            <FileUploadField
              label="Candidate Resume"
              selectedFileName={resumeName}
              onFileSelected={(fileName, file) => {
                if (!file.size || file.size > 10 * 1024 * 1024 || !/\.(pdf|docx?)$/i.test(fileName)) {
                  setFormError('Attach a PDF, DOC, or DOCX resume up to 10 MB.');
                  return;
                }
                setFormError('');
                setResumeName(fileName);
                setResumeFile(file);
              }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">{editing ? 'Save Changes' : 'Register Candidate'}</Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};
