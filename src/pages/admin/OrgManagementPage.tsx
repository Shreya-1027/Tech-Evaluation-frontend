import React, { useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import { PageTransition } from '../../components/PageTransition';
import { MarketType } from '../../types';

interface OrgManagementPageProps {
  mode: 'departments' | 'clients';
}

export const OrgManagementPage: React.FC<OrgManagementPageProps> = ({ mode }) => {
  const { departments, clients, addDepartment, addClient } = useAppState();
  const { showToast } = useToast();

  const [openModal, setOpenModal] = useState(false);
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptHead, setDeptHead] = useState('');
  const [teamsStr, setTeamsStr] = useState('');

  const [clientName, setClientName] = useState('');
  const [clientMarket, setClientMarket] = useState<MarketType>('Domestic');
  const [clientIndustry, setClientIndustry] = useState('');
  const [accountManager, setAccountManager] = useState('');

  const handleAddDept = (e: React.FormEvent) => {
    e.preventDefault();
    addDepartment({
      name: deptName.trim(),
      code: deptCode.trim().toUpperCase(),
      headName: deptHead.trim(),
      teams: teamsStr.split(',').map((t) => t.trim()).filter(Boolean),
      activeEvaluations: 0,
    });
    showToast(`Added department ${deptName}`, 'success');
    setOpenModal(false);
    setDeptName('');
    setDeptCode('');
    setDeptHead('');
    setTeamsStr('');
  };

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    addClient({
      name: clientName.trim(),
      market: clientMarket,
      industry: clientIndustry.trim(),
      accountManager: accountManager.trim(),
      activeRoles: 1,
    });
    showToast(`Added client ${clientName}`, 'success');
    setOpenModal(false);
    setClientName('');
    setClientIndustry('');
    setAccountManager('');
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {mode === 'departments' ? 'Departments & Teams' : 'Clients & Markets'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {mode === 'departments'
              ? 'Configure technical engineering practices, sub-teams, and evaluation capacity'
              : 'Manage client accounts across Domestic, US, and UK recruitment markets'}
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpenModal(true)}>
          {mode === 'departments' ? 'Add Department' : 'Add Client'}
        </Button>
      </Box>

      {mode === 'departments' ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 2.5 }}>
          {departments.map((d) => (
            <Paper key={d.id} sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{d.name}</Typography>
                <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                  {d.code}
                </Typography>
              </Box>
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 1.5 }}>
                Practice Head: <strong>{d.headName}</strong>
              </Typography>
              <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 0.75 }}>
                Teams: {d.teams.join(' · ')}
              </Typography>
              <Typography variant="caption" className="tabular-nums" sx={{ color: 'var(--color-primary)', fontWeight: 700 }}>
                {d.activeEvaluations} Active Evaluations
              </Typography>
            </Paper>
          ))}
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 2.5 }}>
          {clients.map((c) => (
            <Paper key={c.id} sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}><ClientName name={c.name} /></Typography>
                <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>{c.market}</Typography>
              </Box>
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 1 }}>
                Industry: <strong>{c.industry}</strong>
              </Typography>
              <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
                Account Manager: {c.accountManager} · <span className="tabular-nums">{c.activeRoles} active roles</span>
              </Typography>
            </Paper>
          ))}
        </Box>
      )}

      <Dialog open={openModal} onClose={() => setOpenModal(false)} maxWidth="xs" fullWidth>
        <form onSubmit={mode === 'departments' ? handleAddDept : handleAddClient}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {mode === 'departments' ? 'Add Department' : 'Add Client Organization'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            {mode === 'departments' ? (
              <>
                <TextField label="Department Name" value={deptName} onChange={(e) => setDeptName(e.target.value)} required />
                <TextField label="Code (e.g. AI)" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} required />
                <TextField label="Department Head" value={deptHead} onChange={(e) => setDeptHead(e.target.value)} required />
                <TextField label="Teams (comma-separated)" value={teamsStr} onChange={(e) => setTeamsStr(e.target.value)} required />
              </>
            ) : (
              <>
                <TextField label="Client Name" value={clientName} onChange={(e) => setClientName(e.target.value)} required />
                <TextField select label="Market" value={clientMarket} onChange={(e) => setClientMarket(e.target.value as MarketType)}>
                  <MenuItem value="Domestic">Domestic</MenuItem>
                  <MenuItem value="US">US</MenuItem>
                  <MenuItem value="UK">UK</MenuItem>
                </TextField>
                <TextField label="Industry" value={clientIndustry} onChange={(e) => setClientIndustry(e.target.value)} required />
                <TextField label="Account Manager" value={accountManager} onChange={(e) => setAccountManager(e.target.value)} required />
              </>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setOpenModal(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Save</Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};
