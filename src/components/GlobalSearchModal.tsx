import React, { useMemo, useState } from 'react';
import {
  Box,
  Dialog,
  DialogContent,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { ClientName } from './ClientName';
import { StatusBadge } from './StatusBadge';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ open, onClose }) => {
  const [q, setQ] = useState('');
  const { candidates, evaluators, evaluations, reports } = useAppState();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];

    const items: { id: string; title: string; subtitle: string; badge: string; path: string; clientName?: string }[] = [];

    candidates
      .filter(
        (c) =>
          c.name.toLowerCase().includes(term) ||
          c.id.toLowerCase().includes(term) ||
          c.appliedPosition.toLowerCase().includes(term)
      )
      .slice(0, 4)
      .forEach((c) => {
        items.push({
          id: c.id,
          title: c.name,
          subtitle: `Candidate · ${c.appliedPosition}`,
          clientName: c.clientName,
          badge: c.evaluationStatus,
          path: `/candidates/${c.id}`,
        });
      });

    evaluators
      .filter(
        (e) =>
          e.name.toLowerCase().includes(term) ||
          e.skills.some((s) => s.toLowerCase().includes(term))
      )
      .slice(0, 3)
      .forEach((e) => {
        items.push({
          id: e.id,
          title: e.name,
          subtitle: `Evaluator · ${isMainAdmin ? e.team || 'Unassigned' : e.department} · ${e.market}`,
          badge: e.availableToday ? 'Available' : 'Busy',
          path: '/evaluators',
        });
      });

    if (!isMainAdmin) {
      evaluations
        .filter((ev) => ev.id.toLowerCase().includes(term) || ev.candidateName.toLowerCase().includes(term))
        .slice(0, 3)
        .forEach((ev) => {
          items.push({
            id: ev.id,
            title: `${ev.id} — ${ev.candidateName}`,
            subtitle: `Evaluation · ${ev.department} · ${ev.evaluatorName || 'Unassigned'}`,
            badge: ev.status,
            path: '/calendar',
          });
        });

      reports
        .filter((r) => r.title.toLowerCase().includes(term) || r.id.toLowerCase().includes(term))
        .slice(0, 3)
        .forEach((r) => {
          items.push({
            id: r.id,
            title: r.title,
            subtitle: `Report · ${r.reportType}`,
            badge: r.status,
            path: '/reports',
          });
        });
    }

    return items;
  }, [q, candidates, evaluators, evaluations, reports, isMainAdmin]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogContent sx={{ p: 2.5 }}>
        <TextField
          autoFocus
          fullWidth
          placeholder="Search candidates, evaluators, evaluation IDs, or reports..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ color: 'var(--color-primary)' }} />
                </InputAdornment>
              ),
            },
          }}
        />

        <Box sx={{ mt: 2, maxHeight: 340, overflowY: 'auto' }}>
          {!q.trim() ? (
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', py: 3, textAlign: 'center' }}>
              Type a candidate name, skill (e.g. Kubernetes), or record ID (e.g. EVAL-2026-001).
            </Typography>
          ) : results.length === 0 ? (
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', py: 3, textAlign: 'center' }}>
              No matching records found for "{q}".
            </Typography>
          ) : (
            <List disablePadding>
              {results.map((item) => (
                <ListItemButton
                  key={`${item.id}-${item.path}`}
                  onClick={() => {
                    onClose();
                    setQ('');
                    navigate(item.path);
                  }}
                  sx={{
                    borderRadius: '8px',
                    mb: 0.5,
                    border: '1px solid var(--color-border-subtle)',
                    '&:hover': { backgroundColor: 'var(--color-bg-hover)' },
                  }}
                >
                  <ListItemText
                    primary={
                      <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                        {item.title}
                      </Typography>
                    }
                    secondary={
                      <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                        {item.subtitle}{item.clientName && <> · <ClientName name={item.clientName} /></>}
                      </Typography>
                    }
                  />
                  <StatusBadge status={item.badge} />
                </ListItemButton>
              ))}
            </List>
          )}
        </Box>
      </DialogContent>
    </Dialog>
  );
};
