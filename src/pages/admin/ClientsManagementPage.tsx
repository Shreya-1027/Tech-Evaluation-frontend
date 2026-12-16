import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { PageTransition } from '../../components/PageTransition';
import { ClientName } from '../../components/ClientName';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';
import { candidatesApi, clientsApi } from '../../services/apiClient';
import { CandidateDto, ClientDto, MarketType } from '../../types';

export const ClientsManagementPage: React.FC = () => {
  const { showToast } = useToast();
  const { currentUser } = useAuth();
  const canManageClients = currentUser?.role === UserRole.MAIN_ADMIN;
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [selectedClient, setSelectedClient] = useState<ClientDto | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ClientDto | null>(null);
  const [name, setName] = useState('');
  const [market, setMarket] = useState<MarketType>('Domestic');
  const [industry, setIndustry] = useState('');
  const [accountManager, setAccountManager] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [clRes, candRes] = await Promise.all([clientsApi.list(), candidatesApi.list()]);
      setClients(clRes.clients);
      setCandidates(candRes.candidates);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load clients', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setMarket('Domestic');
    setIndustry('');
    setAccountManager('');
    setContactEmail('');
    setModalOpen(true);
  };

  const openEdit = (cl: ClientDto) => {
    setEditing(cl);
    setName(cl.name);
    setMarket(cl.market);
    setIndustry(cl.industry);
    setAccountManager(cl.accountManager);
    setContactEmail(cl.contactEmail);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      if (editing) {
        await clientsApi.update(editing.id, {
          name: name.trim(),
          market,
          industry: industry.trim(),
          accountManager: accountManager.trim(),
          contactEmail: contactEmail.trim(),
        });
        showToast(`Updated client ${name.trim()}`, 'success');
      } else {
        await clientsApi.create({
          name: name.trim(),
          market,
          industry: industry.trim(),
          accountManager: accountManager.trim(),
          contactEmail: contactEmail.trim(),
        });
        showToast(`Added client ${name.trim()}`, 'success');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save client', 'error');
    }
  };

  const handleToggleActive = async (cl: ClientDto) => {
    try {
      await clientsApi.update(cl.id, { active: !cl.active });
      showToast(`${cl.name} ${!cl.active ? 'activated' : 'deactivated'}`, 'info');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update client status', 'error');
    }
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Client Management
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Manage client organizations (e.g., Infosys, JPMorgan Chase, Morgan Stanley), activation status, and associated candidates
          </Typography>
        </Box>
        {canManageClients && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>
            Add Client
          </Button>
        )}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 2.5 }}>
        {clients.map((cl) => {
          const clientCands = candidates.filter((c) => c.clientId === cl.id);
          return (
            <Paper key={cl.id} sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px', opacity: cl.active ? 1 : 0.72 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box sx={{ width: 10, height: 28, borderRadius: 1, backgroundColor: cl.displayColor || '#64748B' }} />
                    <Typography variant="h6" sx={{ fontWeight: 700 }}><ClientName name={cl.name} /></Typography>
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    {cl.industry} · {cl.market}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  {canManageClients && (
                    <Switch size="small" checked={cl.active} onChange={() => handleToggleActive(cl)} />
                  )}
                  {canManageClients && (
                    <Tooltip title="Edit client">
                      <IconButton size="small" onClick={() => openEdit(cl)}>
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </Box>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Contact: {cl.accountManager || '—'} {cl.contactEmail ? `(${cl.contactEmail})` : ''}
              </Typography>
              <Divider sx={{ my: 1.25 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Chip size="small" label={`${clientCands.length} Candidates`} />
                  <Chip size="small" variant="outlined" label={cl.active ? 'Active' : 'Inactive'} color={cl.active ? 'success' : 'default'} />
                </Box>
                <Button size="small" onClick={() => setSelectedClient(cl)}>
                  View Candidates
                </Button>
              </Box>
            </Paper>
          );
        })}
      </Box>

      <Dialog open={modalOpen} onClose={() => setModalOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>{editing ? 'Edit Client' : 'Add Client'}</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField label="Client Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <TextField select label="Market" value={market} onChange={(e) => setMarket(e.target.value as MarketType)}>
              <MenuItem value="Domestic">Domestic</MenuItem>
              <MenuItem value="US">US</MenuItem>
              <MenuItem value="UK">UK</MenuItem>
            </TextField>
            <TextField label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)} />
            <TextField label="Account Manager" value={accountManager} onChange={(e) => setAccountManager(e.target.value)} />
            <TextField label="Contact Email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Save</Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={Boolean(selectedClient)} onClose={() => setSelectedClient(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          Candidates — <ClientName name={selectedClient?.name} />
        </DialogTitle>
        <DialogContent>
          {candidates.filter((c) => c.clientId === selectedClient?.id).length === 0 ? (
            <Typography variant="body2" color="text.secondary">No candidates associated with this client yet.</Typography>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              {candidates
                .filter((c) => c.clientId === selectedClient?.id)
                .map((c) => (
                  <Box key={c.id} sx={{ p: 1.5, borderRadius: '8px', border: '1px solid var(--color-border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{c.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{c.appliedPosition} · {c.primarySkills.join(', ')}</Typography>
                    </Box>
                    <StatusBadge status={c.evaluationStatus} />
                  </Box>
                ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedClient(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};
