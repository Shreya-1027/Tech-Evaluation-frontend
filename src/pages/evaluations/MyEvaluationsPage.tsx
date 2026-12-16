import React, { useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Box,
  Button,
  Divider,
  Paper,
  Typography,
} from '@mui/material';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import LaunchOutlinedIcon from '@mui/icons-material/LaunchOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { formatDateTime } from '../../utils/formatters';

interface MyEvaluationsPageProps {
  historyOnly?: boolean;
}

export const MyEvaluationsPage: React.FC<MyEvaluationsPageProps> = ({ historyOnly = false }) => {
  const { currentUser } = useAuth();
  const { evaluations, evaluators, candidates, markEvaluationConducted } = useAppState();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const myEvaluator = evaluators.find((e) => e.userId === currentUser?.id) || evaluators[0];
  const myList = evaluations.filter((ev) => {
    if (ev.evaluatorId !== myEvaluator.id) return false;
    if (historyOnly) {
      return ['Feedback Submitted', 'Under Review', 'Approved', 'Report Generated', 'Completed'].includes(ev.status);
    }
    return true;
  });

  const [selectedId, setSelectedId] = useState<string>(searchParams.get('id') || myList[0]?.id || '');
  const activeEval = myList.find((e) => e.id === selectedId) || myList[0];
  const linkedCandidate = activeEval ? candidates.find((c) => c.id === activeEval.candidateId) : undefined;

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          {historyOnly ? 'Evaluation History' : 'My Assigned Evaluations'}
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Review candidate resumes, external interview bridge links, and evaluation instructions
        </Typography>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1.4fr' }, gap: 2.5 }}>
        {/* Left List */}
        <Paper sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: 1 }}>
          {myList.length === 0 ? (
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', p: 2 }}>
              No evaluations in this view.
            </Typography>
          ) : (
            myList.map((ev) => {
              const selected = activeEval?.id === ev.id;
              return (
                <Box
                  key={ev.id}
                  onClick={() => setSelectedId(ev.id)}
                  sx={{
                    p: 1.75,
                    borderRadius: '8px',
                    border: `1.5px solid ${selected ? 'var(--color-primary)' : 'var(--color-border-subtle)'}`,
                    backgroundColor: selected ? 'var(--color-bg-hover)' : 'var(--color-bg-card)',
                    cursor: 'pointer',
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.4 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{ev.candidateName}</Typography>
                    <StatusBadge status={ev.status} />
                  </Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
                    {ev.appliedPosition} · <ClientName name={ev.clientName} />
                  </Typography>
                  <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                    {ev.scheduledStart ? formatDateTime(ev.scheduledStart, myEvaluator.timezone) : 'Awaiting Slot'}
                  </Typography>
                </Box>
              );
            })
          )}
        </Paper>

        {/* Right Details Panel */}
        <Paper sx={{ p: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          {!activeEval ? (
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>Select an evaluation to inspect details.</Typography>
          ) : (
            <>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 2 }}>
                <Box>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>{activeEval.candidateName}</Typography>
                  <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                    {activeEval.id} · {activeEval.appliedPosition} · <ClientName name={activeEval.clientName} />
                  </Typography>
                </Box>
                <StatusBadge status={activeEval.status} size="md" />
              </Box>

              <Divider sx={{ my: 2 }} />

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 2.5 }}>
                <Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Evaluation Date & Time</Typography>
                  <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
                    {formatDateTime(activeEval.scheduledStart, myEvaluator.timezone)}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Required Technical Skills</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{activeEval.requiredSkills.join(' · ')}</Typography>
                </Box>
              </Box>

              <Box sx={{ p: 2, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)', border: '1px solid var(--color-border)', mb: 2.5 }}>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700, display: 'block', mb: 0.5 }}>
                  Evaluation Instructions
                </Typography>
                <Typography variant="body2" sx={{ color: 'var(--color-text-primary)', lineHeight: 1.6 }}>
                  {activeEval.instructions}
                </Typography>
              </Box>

              <Box sx={{ p: 2, borderRadius: '8px', background: 'var(--color-primary-soft-bg)', border: '1px solid var(--color-border)', mb: 2.5 }}>
                <Typography variant="caption" sx={{ color: 'var(--color-primary)', fontWeight: 700, display: 'block', mb: 0.5 }}>
                  External Meeting Details (Interviews take place outside this app)
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Platform: {activeEval.meetingPlatform || 'External Video Bridge'}
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                  <LaunchOutlinedIcon sx={{ fontSize: 14 }} /> {activeEval.meetingLink}
                </Typography>
              </Box>

              {linkedCandidate && linkedCandidate.documents.length > 0 && (
                <Box sx={{ mb: 3 }}>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700, display: 'block', mb: 1 }}>
                    Candidate Resume
                  </Typography>
                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: '8px',
                      border: '1px solid var(--color-border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <DescriptionOutlinedIcon sx={{ color: 'var(--color-primary)' }} />
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{linkedCandidate.documents[0].name}</Typography>
                    </Box>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => showToast(`Opened ${linkedCandidate.documents[0].name}`, 'info')}
                    >
                      View Resume
                    </Button>
                  </Box>
                </Box>
              )}

              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
                {activeEval.status === 'Scheduled' && (
                  <Button
                    variant="outlined"
                    onClick={() => {
                      markEvaluationConducted(activeEval.id);
                      showToast('Marked external evaluation as conducted. Ready for feedback.', 'success');
                    }}
                  >
                    Mark External Session Completed
                  </Button>
                )}
                {['Scheduled', 'Awaiting Feedback', 'Correction Required'].includes(activeEval.status) && (
                  <Button
                    variant="contained"
                    onClick={() => navigate(`/submit-feedback?evalId=${activeEval.id}`)}
                  >
                    Submit Structured Feedback
                  </Button>
                )}
              </Box>
            </>
          )}
        </Paper>
      </Box>
    </PageTransition>
  );
};
