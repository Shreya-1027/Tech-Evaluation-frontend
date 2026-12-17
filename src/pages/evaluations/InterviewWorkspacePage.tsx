import { useMeetingPlatforms } from '../../services/useMeetingPlatforms';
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
  MenuItem,
  Paper,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import LaunchOutlinedIcon from '@mui/icons-material/LaunchOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { candidatesApi, interviewsApi } from '../../services/apiClient';
import { InterviewDto, MeetingPlatformType, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { EvaluatorInterviewsView } from './EvaluatorInterviewsView';
import { TeAdminInterviewsView } from './TeAdminInterviewsView';
import { TranscriptsPage } from './TranscriptsPage';

export const InterviewWorkspacePage: React.FC = () => {
  const { currentUser } = useAuth();
  if (currentUser?.role === UserRole.EVALUATOR_ADMIN) {
    return <TeAdminInterviewsView />;
  }
  if (currentUser?.role === UserRole.EVALUATOR) {
    return <EvaluatorInterviewsView />;
  }
  return <AdminInterviewWorkspaceView />;
};

const AdminInterviewWorkspaceView: React.FC = () => {
  const meetingApps = useMeetingPlatforms();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN || currentUser?.role === UserRole.MAIN_ADMIN;
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;

  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [platformTab, setPlatformTab] = useState<'All' | MeetingPlatformType>('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('id') || '');
  const [notesDraft, setNotesDraft] = useState('');
  const [elapsedSecs, setElapsedSecs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Manual meeting link fallback modal (Admin only)
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [manualPlatform, setManualPlatform] = useState<MeetingPlatformType>('Zoom');
  const [incompleteOpen, setIncompleteOpen] = useState(false);
  const [incompleteReason, setIncompleteReason] = useState('');
  const [incompleteRemarks, setIncompleteRemarks] = useState('');

  const loadInterviews = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await interviewsApi.list({
        platform: platformTab === 'All' ? undefined : platformTab,
        status: statusFilter === 'All' ? undefined : statusFilter,
      });
      const records = Array.isArray(res?.interviews) ? res.interviews : [];
      setInterviews(records);
      if (records.length > 0) {
        const paramId = searchParams.get('id');
        setSelectedId((prev) =>
          paramId && records.some((i) => i.id === paramId)
            ? paramId
            : prev && records.some((i) => i.id === prev)
            ? prev
            : records[0].id
        );
      } else {
        setSelectedId('');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load interviews';
      setLoadError(message);
      setInterviews([]);
      setSelectedId('');
      showToast(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [platformTab, statusFilter, searchParams, showToast]);

  useEffect(() => {
    void loadInterviews();
  }, [loadInterviews]);

  const activeInterview = useMemo(
    () => interviews.find((i) => i.id === selectedId) || interviews[0] || null,
    [interviews, selectedId]
  );

  useEffect(() => {
    if (activeInterview) {
      setNotesDraft(activeInterview.notes || '');
      if (activeInterview.status === 'In Progress' && activeInterview.startedAt) {
        const base = Math.max(0, Math.floor((Date.now() - new Date(activeInterview.startedAt).getTime()) / 1000));
        setElapsedSecs(base);
      } else {
        setElapsedSecs(0);
      }
    }
  }, [activeInterview?.id, activeInterview?.status, activeInterview?.startedAt]);

  useEffect(() => {
    if (activeInterview?.status !== 'In Progress') return;
    const id = setInterval(() => setElapsedSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [activeInterview?.status]);

  const formatTimer = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const replaceInterview = (updated: InterviewDto) => {
    setInterviews((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  };

  const handleStartInterview = async () => {
    if (!activeInterview) return;
    try {
      const res = await interviewsApi.start(activeInterview.id);
      replaceInterview(res.interview);
      showToast('Interview started — live timer & transcript session active', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to start interview', 'error');
    }
  };

  const handleCompleteInterview = async () => {
    if (!activeInterview) return;
    try {
      const res = await interviewsApi.complete(activeInterview.id, { notes: notesDraft, finalizeTranscript: true });
      replaceInterview(res.interview);
      showToast('Interview completed and transcript finalized', 'success');
      navigate(`/tech-evaluation-sheet?evalId=${encodeURIComponent(activeInterview.id)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to complete interview', 'error');
    }
  };

  const handleMarkIncomplete = async () => {
    if (!activeInterview || !incompleteReason) {
      showToast('Select a reason before marking the interview incomplete', 'error');
      return;
    }
    if (incompleteReason === 'Other' && !incompleteRemarks.trim()) {
      showToast('Remarks are required when selecting Other', 'error');
      return;
    }
    try {
      const res = await interviewsApi.markIncomplete(activeInterview.id, {
        reason: incompleteReason,
        remarks: incompleteRemarks.trim() || undefined,
      });
      replaceInterview(res.interview);
      setIncompleteOpen(false);
      setIncompleteReason('');
      setIncompleteRemarks('');
      showToast('Interview marked incomplete. It will not count as a completed evaluation.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to mark interview incomplete', 'error');
    }
  };

  const handleSaveNotes = async () => {
    if (!activeInterview) return;
    try {
      const res = await interviewsApi.updateNotes(activeInterview.id, notesDraft);
      replaceInterview(res.interview);
      showToast('Interview notes saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save notes', 'error');
    }
  };

  const handleDownloadResume = async () => {
    if (!activeInterview) return;
    try {
      const file = await candidatesApi.resume(activeInterview.candidateId, activeInterview.resumeName);
      const url = URL.createObjectURL(file.blob);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = file.fileName || activeInterview.resumeName || `${activeInterview.candidateName}_resume`;
      anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to download the candidate resume.', 'error');
    }
  };

  const handleSaveManualLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInterview || !manualUrl.trim()) return;
    try {
      const res = await interviewsApi.saveManualMeetingLink(activeInterview.id, manualUrl.trim(), manualPlatform);
      replaceInterview(res.interview);
      showToast('Manual meeting link saved', 'success');
      setLinkModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid meeting URL', 'error');
    }
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {isAdmin ? 'Interview Management & Meeting Platforms' : 'Assigned Technical Interviews'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Access scheduled meetings, candidate resumes, live interview timer, and structured Q&A transcripts
          </Typography>
        </Box>
        <TextField select size="small" label="Interview Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 180 }}>
          {['All', 'Scheduled', 'Upcoming', 'In Progress', 'Completed', 'Rescheduled', 'Cancelled', 'Evaluation Requested', 'Pending Assignment'].map((st) => (
            <MenuItem key={st} value={st}>{st}</MenuItem>
          ))}
        </TextField>
      </Box>

      {/* Meeting Platform Tabs (Section 8.2) */}
      <Paper sx={{ mb: 2.5, px: 1, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Tabs value={platformTab} onChange={(_, v) => setPlatformTab(v)} variant="scrollable" scrollButtons="auto">
          <Tab value="All" label="All Platforms" />
          {meetingApps.map(name => <Tab key={name} value={name} label={name} />)}
        </Tabs>
      </Paper>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '360px 1fr' }, gap: 2.5 }}>
        {/* Left Interview List */}
        <Paper sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: 1.25, maxHeight: 760, overflowY: 'auto' }}>
          {loading ? (
            <Box sx={{ p: 3, textAlign: 'center' }}>
              <CircularProgress size={24} />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Loading interviews...
              </Typography>
            </Box>
          ) : loadError ? (
            <Alert severity="error" sx={{ borderRadius: '8px' }} action={
              <Button color="inherit" size="small" onClick={() => void loadInterviews()}>
                Retry
              </Button>
            }>
              {loadError}
            </Alert>
          ) : interviews.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
              No interviews found for this platform / status filter.
            </Typography>
          ) : (
            interviews.map((iv) => {
              const selected = activeInterview?.id === iv.id;
              return (
                <Box
                  key={iv.id}
                  onClick={() => setSelectedId(iv.id)}
                  sx={{
                    p: 1.75,
                    borderRadius: '8px',
                    border: `1.5px solid ${selected ? 'var(--color-primary)' : 'var(--color-border-subtle)'}`,
                    backgroundColor: selected ? 'var(--color-bg-hover)' : 'var(--color-bg-card)',
                    cursor: 'pointer',
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.4 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{iv.candidateName}</Typography>
                    <StatusBadge status={iv.status} />
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {iv.appliedPosition} · <strong><ClientName name={iv.clientName} /></strong>
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    Evaluator: {iv.evaluatorName || 'Pending'} · {iv.meetingPlatform || 'Platform TBD'}
                  </Typography>
                  <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                    {iv.scheduledStart ? `${formatDateTime(iv.scheduledStart, iv.timezone)} (${iv.durationMins}m)` : 'Not Scheduled'}
                  </Typography>
                </Box>
              );
            })
          )}
        </Paper>

        {/* Right Interview Interface */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {loading ? (
            <Paper sx={{ p: 4, textAlign: 'center', border: '1px solid var(--color-border)', borderRadius: '10px' }}>
              <CircularProgress size={28} />
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                Loading interview workspace...
              </Typography>
            </Paper>
          ) : loadError ? (
            <Alert severity="error" sx={{ borderRadius: '10px' }}>
              Interview data could not be loaded. Use Retry in the interview list.
            </Alert>
          ) : !activeInterview ? (
            <Paper sx={{ p: 4, textAlign: 'center', border: '1px solid var(--color-border)', borderRadius: '10px' }}>
              <Typography color="text.secondary">Select an interview to open the evaluation workspace.</Typography>
            </Paper>
          ) : (
            <>
              <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 2 }}>
                  <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
                      <Typography variant="h5" sx={{ fontWeight: 700 }}>{activeInterview.candidateName}</Typography>
                      <StatusBadge status={activeInterview.status} size="md" />
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                      {activeInterview.id} · {activeInterview.appliedPosition} · Client: <strong><ClientName name={activeInterview.clientName} /></strong>
                    </Typography>
                  </Box>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                    <Chip
                      icon={<TimerOutlinedIcon />}
                      label={activeInterview.status === 'In Progress' ? `Live: ${formatTimer(elapsedSecs)}` : `${activeInterview.durationMins} mins`}
                      color={activeInterview.status === 'In Progress' ? 'warning' : 'default'}
                      className="font-mono-tabular"
                      sx={{ fontWeight: 700 }}
                    />
                    {['Scheduled', 'Upcoming', 'Rescheduled'].includes(activeInterview.status) && (
                      <Button variant="contained" startIcon={<PlayArrowOutlinedIcon />} onClick={handleStartInterview}>
                        Start Interview
                      </Button>
                    )}
                    {['Scheduled', 'In Progress', 'Rescheduled'].includes(activeInterview.status) && (
                      <Button variant="contained" color="success" startIcon={<CheckCircleOutlineIcon />} onClick={handleCompleteInterview}>
                        Complete Interview
                      </Button>
                    )}
                    {currentUser?.role === UserRole.EVALUATOR && ['Scheduled', 'In Progress', 'Rescheduled'].includes(activeInterview.status) && (
                      <Button variant="outlined" color="error" onClick={() => setIncompleteOpen(true)}>
                        Mark Incomplete
                      </Button>
                    )}
                  </Box>
                </Box>

                <Divider sx={{ my: 2 }} />

                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2, mb: 2 }}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Candidate Contact & Resume</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {activeInterview.candidateEmail} · {activeInterview.candidatePhone || '—'}
                    </Typography>
                    {activeInterview.resumeName ? (
                      <Button size="small" sx={{ mt: 0.5, px: 0, justifyContent: 'flex-start' }} onClick={() => void handleDownloadResume()}>
                        Resume: {activeInterview.resumeName}
                      </Button>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        Resume: Not uploaded
                      </Typography>
                    )}
                    {activeInterview.resumeText && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                        {activeInterview.resumeText}
                      </Typography>
                    )}
                  </Box>

                  <Box>
                    <Typography variant="caption" color="text.secondary">Required Technical Skills & Schedule</Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, my: 0.5 }}>
                      {activeInterview.requiredSkills.map((sk) => (
                        <Chip key={sk} size="small" label={sk} />
                      ))}
                    </Box>
                    <Typography variant="caption" className="font-mono-tabular" color="text.secondary" sx={{ display: 'block' }}>
                      Slot: {activeInterview.scheduledStart ? formatDateTime(activeInterview.scheduledStart, activeInterview.timezone) : 'TBD'} · Buffer: {activeInterview.bufferMins}m
                    </Typography>
                  </Box>
                </Box>

                <Box sx={{ p: 1.75, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)', border: '1px solid var(--color-border-subtle)', mb: 2 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                    Interview Instructions & Job Description
                  </Typography>
                  <Typography variant="body2">{activeInterview.instructions}</Typography>
                  {activeInterview.jobDescription && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                      JD: {activeInterview.jobDescription}
                    </Typography>
                  )}
                </Box>

                {/* Meeting Platform & Join Link (Zero Fake URLs) */}
                <Box sx={{ p: 2, borderRadius: '8px', background: 'var(--color-primary-soft-bg)', border: '1px solid var(--color-border)', mb: 2 }}>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
                    <Box>
                      <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-primary)', display: 'block' }}>
                        Meeting Platform: {activeInterview.meetingPlatform || 'Not Selected'}
                      </Typography>
                      {activeInterview.meetingLink ? (
                        <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-all' }}>
                          {activeInterview.meetingLink}
                        </Typography>
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          {activeInterview.meetingErrorMessage || 'Enter a meeting link to let participants join.'}
                        </Typography>
                      )}
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      {activeInterview.meetingLink && (
                        <Button
                          variant="contained"
                          size="small"
                          startIcon={<LaunchOutlinedIcon />}
                          href={activeInterview.meetingLink}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Join Meeting
                        </Button>
                      )}
                      {isAdmin && !isEvaluatorAdmin && (
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<LinkOutlinedIcon />}
                          onClick={() => {
                            setManualPlatform(activeInterview.meetingPlatform || 'Zoom');
                            setManualUrl(activeInterview.meetingLink || '');
                            setLinkModalOpen(true);
                          }}
                        >
                          {activeInterview.meetingLink ? 'Update Meeting Link' : 'Enter Manual Link'}
                        </Button>
                      )}
                    </Box>
                  </Box>
                </Box>

                {/* Interview Notes */}
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <TextField
                    label="Interview Notes"
                    multiline
                    minRows={2}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button size="small" variant="outlined" onClick={handleSaveNotes}>
                      Save Notes
                    </Button>
                  </Box>
                </Box>
              </Paper>

              {/* Embedded Question-Based Transcript Section */}
              <TranscriptsPage embeddedInterviewId={activeInterview.id} />
            </>
          )}
        </Box>
      </Box>

      <Dialog open={incompleteOpen} onClose={() => setIncompleteOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Mark Interview Incomplete</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
          <Alert severity="warning">
            An incomplete interview will not be recorded as a completed evaluation or report.
          </Alert>
          <TextField
            select
            label="Reason"
            value={incompleteReason}
            onChange={(e) => setIncompleteReason(e.target.value)}
            required
          >
            <MenuItem value="Candidate did not join the meeting">Candidate did not join the meeting</MenuItem>
            <MenuItem value="Candidate did not answer the call">Candidate did not answer the call</MenuItem>
            <MenuItem value="Evaluator waited, but candidate did not join">Evaluator waited, but the candidate did not join</MenuItem>
            <MenuItem value="Candidate was unavailable">Candidate was unavailable</MenuItem>
            <MenuItem value="Interview was interrupted or could not be completed">Interview was interrupted or could not be completed</MenuItem>
            <MenuItem value="Other">Other</MenuItem>
          </TextField>
          <TextField
            label={incompleteReason === 'Other' ? 'Mandatory Remarks' : 'Remarks (Optional)'}
            multiline
            minRows={3}
            value={incompleteRemarks}
            onChange={(e) => setIncompleteRemarks(e.target.value)}
            required={incompleteReason === 'Other'}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setIncompleteOpen(false)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={() => void handleMarkIncomplete()}>
            Confirm Incomplete
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={linkModalOpen} onClose={() => setLinkModalOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveManualLink}>
          <DialogTitle sx={{ fontWeight: 700 }}>Admin Fallback: Enter Official Meeting Link</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <Alert severity="info">
              Enter a manual link if the meeting app cannot generate one.
            </Alert>
            <TextField
              select
              label="Meeting Platform"
              value={manualPlatform}
              onChange={(e) => setManualPlatform(e.target.value as MeetingPlatformType)}
            >
              {meetingApps.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
            </TextField>
            <TextField
              label="Meeting Join URL"
              placeholder="https://..."
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              required
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setLinkModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Save Meeting Link</Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};
