import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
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
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PlaylistAddCheckOutlinedIcon from '@mui/icons-material/PlaylistAddCheckOutlined';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { FileUploadField } from '../../components/FileUploadField';
import { Candidate, MarketType, UserRole } from '../../types';
import { formatDateOnly } from '../../utils/formatters';

export const CandidatesPage: React.FC = () => {
  const { candidates, clients, departments, addCandidate, updateCandidate, requestEvaluation } = useAppState();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;

  const [marketFilter, setMarketFilter] = useState<string>('All');
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Add/Edit Candidate Dialog
  const [formOpen, setFormOpen] = useState(false);
  const [editingCandidate, setEditingCandidate] = useState<Candidate | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [position, setPosition] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [experienceYears, setExperienceYears] = useState<number>(5);
  const [clientName, setClientName] = useState(clients[0]?.name || 'Veridian Financial');
  const [department, setDepartment] = useState(departments[0]?.name || 'Backend Engineering');
  const [market, setMarket] = useState<MarketType>('Domestic');
  const [location, setLocation] = useState('');
  const [currentCompany, setCurrentCompany] = useState('');
  const [resumeFile, setResumeFile] = useState('');
  const [formError, setFormError] = useState('');

  // Request Evaluation Dialog
  const [reqCandidate, setReqCandidate] = useState<Candidate | null>(null);
  const [reqInstructions, setReqInstructions] = useState('');
  const [reqPriority, setReqPriority] = useState<'Standard' | 'Priority' | 'Urgent'>('Standard');

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (marketFilter !== 'All' && c.market !== marketFilter) return false;
      if (deptFilter !== 'All' && c.department !== deptFilter) return false;
      if (statusFilter !== 'All' && c.evaluationStatus !== statusFilter) return false;
      return true;
    });
  }, [candidates, marketFilter, deptFilter, statusFilter]);

  const openAddDialog = () => {
    setEditingCandidate(null);
    setName('');
    setEmail('');
    setPhone('');
    setPosition('');
    setSkillsText('');
    setExperienceYears(5);
    setClientName(clients[0]?.name || 'Veridian Financial');
    setDepartment(departments[0]?.name || 'Backend Engineering');
    setMarket('Domestic');
    setLocation('');
    setCurrentCompany('');
    setResumeFile('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditDialog = (c: Candidate) => {
    setEditingCandidate(c);
    setName(c.name);
    setEmail(c.email);
    setPhone(c.phone);
    setPosition(c.appliedPosition);
    setSkillsText(c.skills.join(', '));
    setExperienceYears(c.experienceYears);
    setClientName(c.clientName);
    setDepartment(c.department);
    setMarket(c.market);
    setLocation(c.location);
    setCurrentCompany(c.currentCompany);
    setResumeFile(c.documents[0]?.name || '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSaveCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@') || !position.trim() || !skillsText.trim()) {
      setFormError('Please fill in candidate name, valid email, applied position, and technical skills.');
      return;
    }
    const clientObj = clients.find((cl) => cl.name === clientName) || clients[0];
    const deptObj = departments.find((d) => d.name === department) || departments[0];
    const skills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingCandidate) {
      updateCandidate(editingCandidate.id, {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        appliedPosition: position.trim(),
        skills,
        experienceYears: Number(experienceYears),
        clientId: clientObj.id,
        clientName: clientObj.name,
        department: deptObj.name,
        market,
        location: location.trim() || editingCandidate.location,
        currentCompany: currentCompany.trim() || editingCandidate.currentCompany,
      });
      showToast(`Updated candidate ${name}`, 'success');
    } else {
      addCandidate(
        {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || '+91 98000 00000',
          skills,
          experienceYears: Number(experienceYears),
          appliedPosition: position.trim(),
          clientId: clientObj.id,
          clientName: clientObj.name,
          department: deptObj.name,
          team: deptObj.teams[0] || 'Core Team',
          market,
          recruiterId: currentUser?.id || 'USR-02',
          recruiterName: currentUser?.name || 'Ananya Sharma',
          evaluationStatus: 'Draft',
          currentCompany: currentCompany.trim() || 'Enterprise Tech Corp',
          noticePeriod: '30 Days',
          location: location.trim() || (market === 'Domestic' ? 'Bengaluru, IN' : market === 'US' ? 'New York, US' : 'London, UK'),
          summary: `${experienceYears} years of experience across ${skills.join(', ')}.`,
        },
        resumeFile || `${name.trim().replace(/\s+/g, '_')}_Resume.pdf`
      );
      showToast(`Added candidate ${name}`, 'success');
    }
    setFormOpen(false);
  };

  const handleConfirmRequestEval = () => {
    if (!reqCandidate) return;
    requestEvaluation(
      reqCandidate.id,
      reqInstructions || `Technical assessment for ${reqCandidate.appliedPosition} (${reqCandidate.skills.join(', ')}).`,
      reqPriority
    );
    showToast(`Evaluation requested for ${reqCandidate.name}`, 'success');
    setReqCandidate(null);
    setReqInstructions('');
  };

  const columns: ColumnDef<Candidate>[] = [
    {
      id: 'id',
      label: 'Candidate ID',
      sortable: true,
      sortValue: (r) => r.id,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.id}
        </Typography>
      ),
    },
    {
      id: 'name',
      label: 'Candidate',
      sortable: true,
      sortValue: (r) => r.name,
      minWidth: 165,
      render: (r) => (
        <Box>
          <Typography
            variant="body2"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/candidates/${r.id}`);
            }}
            sx={{ fontWeight: 700, color: 'var(--color-text-primary)', cursor: 'pointer', '&:hover': { color: 'var(--color-primary)', textDecoration: 'underline' } }}
          >
            {r.name}
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
            {r.email}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'phone',
      label: 'Contact',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-muted)' }}>
          {r.phone}
        </Typography>
      ),
    },
    {
      id: 'skills',
      label: 'Technical Skills',
      minWidth: 180,
      render: (r) => (
        <Typography variant="caption" sx={{ color: 'var(--color-text-primary)', fontWeight: 500 }}>
          {r.skills.slice(0, 3).join(' · ')}
          {r.skills.length > 3 ? ` +${r.skills.length - 3}` : ''}
        </Typography>
      ),
    },
    {
      id: 'experience',
      label: 'Exp.',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.experienceYears,
      render: (r) => (
        <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 600 }}>
          {r.experienceYears} yrs
        </Typography>
      ),
    },
    {
      id: 'position',
      label: 'Applied Position',
      minWidth: 160,
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>{r.appliedPosition}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.department}</Typography>
        </Box>
      ),
    },
    {
      id: 'client',
      label: 'Client / Market',
      minWidth: 145,
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>{r.clientName}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.market}</Typography>
        </Box>
      ),
    },
    {
      id: 'recruiter',
      label: 'Recruiter',
      render: (r) => <Typography variant="caption">{r.recruiterName}</Typography>,
    },
    {
      id: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.evaluationStatus,
      render: (r) => <StatusBadge status={r.evaluationStatus} />,
    },
    {
      id: 'created',
      label: 'Created',
      sortable: true,
      sortValue: (r) => r.createdDate,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
          {formatDateOnly(r.createdDate)}
        </Typography>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="View Profile">
            <IconButton size="small" onClick={() => navigate(`/candidates/${r.id}`)}>
              <VisibilityOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {!isMainAdmin && (
            <>
              <Tooltip title="Edit Candidate">
                <IconButton size="small" onClick={() => openEditDialog(r)}>
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {r.evaluationStatus === 'Draft' && (
                <Tooltip title="Request Evaluation">
                  <IconButton
                    size="small"
                    sx={{ color: 'var(--color-primary)' }}
                    onClick={() => {
                      setReqCandidate(r);
                      setReqInstructions(`Assess production engineering skills in ${r.skills.join(', ')}.`);
                    }}
                  >
                    <PlaylistAddCheckOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </>
          )}
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Candidate Management
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {isMainAdmin
              ? 'Read-only directory of candidate profiles, statuses, and technical evaluation progress'
              : 'Manage candidate profiles, resumes, evaluation requests, and approved technical reports'}
          </Typography>
        </Box>
        {!isMainAdmin && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAddDialog}>
            Add Candidate
          </Button>
        )}
      </Box>

      <DataTable
        rows={filteredCandidates}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search by ID, name, skills, or client..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          r.appliedPosition.toLowerCase().includes(q) ||
          r.clientName.toLowerCase().includes(q) ||
          r.skills.some((s) => s.toLowerCase().includes(q))
        }
        onRowClick={(r) => navigate(`/candidates/${r.id}`)}
        toolbarExtras={
          <>
            <TextField
              select
              size="small"
              label="Market"
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value)}
              sx={{ minWidth: 120 }}
            >
              <MenuItem value="All">All Markets</MenuItem>
              <MenuItem value="Domestic">Domestic</MenuItem>
              <MenuItem value="US">US</MenuItem>
              <MenuItem value="UK">UK</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              label="Department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              sx={{ minWidth: 165 }}
            >
              <MenuItem value="All">All Departments</MenuItem>
              {departments.map((d) => (
                <MenuItem key={d.id} value={d.name}>
                  {d.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              sx={{ minWidth: 165 }}
            >
              <MenuItem value="All">All Statuses</MenuItem>
              {[
                'Draft',
                'Evaluation Requested',
                'Pending Assignment',
                'Assigned',
                'Scheduled',
                'Awaiting Feedback',
                'Feedback Submitted',
                'Under Review',
                'Correction Required',
                'Approved',
                'Report Generated',
                'Completed',
                'Cancelled',
              ].map((st) => (
                <MenuItem key={st} value={st}>
                  {st}
                </MenuItem>
              ))}
            </TextField>
          </>
        }
      />

      {/* Add / Edit Candidate Modal */}
      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveCandidate}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingCandidate ? `Edit Candidate — ${editingCandidate.id}` : 'Add New Candidate'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            {formError && (
              <Typography variant="caption" sx={{ color: 'var(--color-error)', fontWeight: 600 }}>
                {formError}
              </Typography>
            )}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              <TextField label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <TextField label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <TextField label="Contact Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <TextField
                label="Experience (Years)"
                type="number"
                value={experienceYears}
                onChange={(e) => setExperienceYears(Number(e.target.value))}
                slotProps={{ htmlInput: { min: 0, max: 35 } }}
              />
              <TextField label="Applied Position" value={position} onChange={(e) => setPosition(e.target.value)} required />
              <TextField label="Current Company" value={currentCompany} onChange={(e) => setCurrentCompany(e.target.value)} />
              <TextField select label="Client" value={clientName} onChange={(e) => setClientName(e.target.value)}>
                {clients.map((cl) => (
                  <MenuItem key={cl.id} value={cl.name}>{cl.name}</MenuItem>
                ))}
              </TextField>
              <TextField select label="Department" value={department} onChange={(e) => setDepartment(e.target.value)}>
                {departments.map((d) => (
                  <MenuItem key={d.id} value={d.name}>{d.name}</MenuItem>
                ))}
              </TextField>
              <TextField select label="Market" value={market} onChange={(e) => setMarket(e.target.value as MarketType)}>
                <MenuItem value="Domestic">Domestic</MenuItem>
                <MenuItem value="US">US</MenuItem>
                <MenuItem value="UK">UK</MenuItem>
              </TextField>
              <TextField label="Location" value={location} onChange={(e) => setLocation(e.target.value)} />
            </Box>
            <TextField
              label="Technical Skills (comma-separated)"
              placeholder="e.g. React, TypeScript, GraphQL, Node.js"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              required
              fullWidth
            />
            <FileUploadField
              selectedFileName={resumeFile}
              onFileSelected={(fn) => setResumeFile(fn)}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">
              {editingCandidate ? 'Save Changes' : 'Create Candidate'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Request Evaluation Modal */}
      <Dialog open={Boolean(reqCandidate)} onClose={() => setReqCandidate(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          Request Technical Evaluation — {reqCandidate?.name}
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
          <TextField
            select
            label="Priority Level"
            value={reqPriority}
            onChange={(e) => setReqPriority(e.target.value as 'Standard' | 'Priority' | 'Urgent')}
          >
            <MenuItem value="Standard">Standard</MenuItem>
            <MenuItem value="Priority">Priority</MenuItem>
            <MenuItem value="Urgent">Urgent</MenuItem>
          </TextField>
          <TextField
            label="Evaluation Focus & Instructions"
            multiline
            minRows={3}
            value={reqInstructions}
            onChange={(e) => setReqInstructions(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setReqCandidate(null)}>Cancel</Button>
          <Button variant="contained" onClick={handleConfirmRequestEval}>
            Submit Evaluation Request
          </Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};
