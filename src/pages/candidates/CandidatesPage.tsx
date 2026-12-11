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
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { FileUploadField } from '../../components/FileUploadField';
import { candidatesApi, clientsApi } from '../../services/apiClient';
import { CandidateDto, ClientDto, MarketType } from '../../types';

export const CandidatesPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [clientFilter, setClientFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Add / Edit Candidate Dialog
  const [formOpen, setFormOpen] = useState(false);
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
      if (statusFilter !== 'All' && c.evaluationStatus !== statusFilter) return false;
      return true;
    });
  }, [candidates, clientFilter, statusFilter]);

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
    setMarket(c.market);
    setFormError('');
    setFormOpen(true);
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
          resumeName: resumeName || `${name.trim().replace(/\s+/g, '_')}_Resume.pdf`,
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
      render: (r) => (
        <Typography variant="caption" sx={{ color: 'var(--color-primary)', fontWeight: 600 }}>
          {r.resumeName || '—'}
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
          <Button
            size="small"
            variant="contained"
            startIcon={<AutoAwesomeOutlinedIcon fontSize="small" />}
            onClick={() => navigate(`/matching?candidateId=${r.id}`)}
          >
            Match
          </Button>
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
            Register candidates, analyze required primary/secondary skillsets, and launch intelligent evaluator matching
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openAddDialog}>
          Add Candidate
        </Button>
      </Box>

      <DataTable
        rows={filteredCandidates}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search candidate, client, position, or skillset..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.clientName.toLowerCase().includes(q) ||
          r.appliedPosition.toLowerCase().includes(q) ||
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
            <TextField select size="small" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 170 }}>
              {['All', 'Evaluation Requested', 'Pending Assignment', 'Scheduled', 'In Progress', 'Completed', 'Cancelled'].map((st) => (
                <MenuItem key={st} value={st}>{st}</MenuItem>
              ))}
            </TextField>
          </Box>
        }
      />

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
              onFileSelected={(fileName) => setResumeName(fileName)}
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
