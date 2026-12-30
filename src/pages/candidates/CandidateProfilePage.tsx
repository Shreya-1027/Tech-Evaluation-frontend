import React, { useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Box,
  Button,
  Divider,
  Paper,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import PlaylistAddCheckOutlinedIcon from '@mui/icons-material/PlaylistAddCheckOutlined';
import { useNavigate, useParams } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { WorkflowStepper } from '../../components/WorkflowStepper';
import { ActivityTimeline } from '../../components/ActivityTimeline';
import { FileUploadField } from '../../components/FileUploadField';
import { ReportPreviewModal } from '../../components/ReportPreviewModal';
import { SubmittedEvaluationOutputs } from '../../components/SubmittedEvaluationOutputs';
import { PageTransition } from '../../components/PageTransition';
import { ReportRecord, UserRole } from '../../types';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';
import { interviewsApi } from '../../services/apiClient';

export const CandidateProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const {
    candidates,
    evaluations,
    feedbacks,
    reports,
    auditLogs,
    uploadCandidateDocument,
    updateCandidate,
    syncBackendInterviews,
  } = useAppState();

  const [tab, setTab] = useState(0);
  const [previewReport, setPreviewReport] = useState<ReportRecord | null>(null);
  const [reqNote, setReqNote] = useState('');

  const candidate = candidates.find((c) => c.id === id);
  if (!candidate) {
    return (
      <Paper sx={{ p: 4, textAlign: 'center', border: '1px solid var(--color-border)' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>Candidate not found</Typography>
        <Button variant="contained" onClick={() => navigate('/candidates')}>Back to Candidates</Button>
      </Paper>
    );
  }

  const candEvals = evaluations.filter((e) => e.candidateId === candidate.id);
  const activeEval = candEvals[0];
  const candFeedbacks = feedbacks.filter((f) => f.candidateId === candidate.id);
  const candReports = reports.filter((r) => r.candidateName === candidate.name);
  const candLogs = auditLogs.filter(
    (l) => l.recordReference === candidate.id || l.details.includes(candidate.name)
  );

  return (
    <PageTransition>
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate('/candidates')}
        sx={{ mb: 2, pl: 0, color: 'var(--color-primary)' }}
      >
        Back to Candidates
      </Button>

      {/* Candidate Header Card */}
      <Paper sx={{ p: 3, mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 2.5 }}>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mb: 0.75 }}>
              <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.65rem' } }}>
                {candidate.name}
              </Typography>
              <StatusBadge status={candidate.evaluationStatus} size="md" />
            </Box>
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
              {!isEvaluatorAdmin && <><span className="font-mono-tabular">{candidate.id}</span> · </>}{candidate.appliedPosition} · <ClientName name={candidate.clientName} /> ({candidate.market})
            </Typography>
          </Box>

          {!isMainAdmin && candidate.evaluationStatus === 'Draft' && (
            <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center' }}>
              <TextField
                size="small"
                placeholder="Instructions for evaluator..."
                value={reqNote}
                onChange={(e) => setReqNote(e.target.value)}
                sx={{ width: 240 }}
              />
              <Button
                variant="contained"
                startIcon={<PlaylistAddCheckOutlinedIcon />}
                onClick={async () => {
                  try {
                    const { interview } = await interviewsApi.create({
                      candidateId: candidate.id,
                      instructions: reqNote || `Assess ${candidate.skills.join(', ')} proficiency.`,
                      priority: 'Standard',
                    });
                    syncBackendInterviews([interview]);
                    updateCandidate(candidate.id, { evaluationStatus: 'Evaluation Requested' });
                    showToast(`Evaluation requested for ${candidate.name}`, 'success');
                  } catch (error) {
                    showToast(error instanceof Error ? error.message : 'Could not submit evaluation request.', 'error');
                  }
                }}
              >
                Request Evaluation
              </Button>
            </Box>
          )}
        </Box>

        <Divider sx={{ mb: 2 }} />
        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700, display: 'block', mb: 1 }}>
          Candidate Evaluation Journey
        </Typography>
        <WorkflowStepper
          currentStepIndex={activeEval?.workflowStepIndex ?? 0}
          cancelled={candidate.evaluationStatus === 'Cancelled'}
        />
      </Paper>

      {/* 6 Required Profile Tabs */}
      <Paper sx={{ border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ borderBottom: '1px solid var(--color-border)', px: 2, backgroundColor: 'var(--color-bg-subtle)' }}
        >
          <Tab label="Overview" />
          <Tab label="Professional Details" />
          <Tab label={`Documents (${candidate.documents.length})`} />
          <Tab label={`Evaluation History (${candEvals.length})`} />
          <Tab label={`Feedback & Reports (${candFeedbacks.length + candReports.length})`} />
          <Tab label="Activity Timeline" />
        </Tabs>

        <Box sx={{ p: 3 }}>
          {tab === 0 && (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                  Candidate Summary
                </Typography>
                <Typography variant="body2" sx={{ color: 'var(--color-text-muted)', lineHeight: 1.7, mb: 2.5 }}>
                  {candidate.summary}
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Email</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{candidate.email}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Phone</Typography>
                    <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 600 }}>{candidate.phone}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Location</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{candidate.location}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Assigned Recruiter</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{candidate.recruiterName}</Typography>
                  </Box>
                </Box>
              </Box>

              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                  Current Assignment Snapshot
                </Typography>
                {activeEval ? (
                  <Box sx={{ p: 2, borderRadius: '8px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-subtle)' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                      <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                        {activeEval.id}
                      </Typography>
                      <StatusBadge status={activeEval.status} />
                    </Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      Evaluator: {activeEval.evaluatorName || 'Pending Assignment'}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mt: 0.5 }}>
                      Scheduled: {activeEval.scheduledStart ? formatDateTime(activeEval.scheduledStart, activeEval.timezone) : 'Not scheduled yet'}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-muted)', display: 'block', mt: 1 }}>
                      Instructions: {activeEval.instructions}
                    </Typography>
                  </Box>
                ) : (
                  <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                    {isMainAdmin
                      ? 'No evaluation requested yet for this candidate.'
                      : 'No evaluation requested yet. Use "Request Evaluation" above to start the workflow.'}
                  </Typography>
                )}
              </Box>
            </Box>
          )}

          {tab === 1 && (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2.5 }}>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Current Employer</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{candidate.currentCompany}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Total Experience</Typography>
                <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 700 }}>{candidate.experienceYears} Years</Typography>
              </Box>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Notice Period</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{candidate.noticePeriod}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{isMainAdmin ? 'Team' : 'Department & Team'}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{isMainAdmin ? candidate.team || 'Unassigned' : <>{candidate.department} · {candidate.team}</>}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Target Client</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}><ClientName name={candidate.clientName} /></Typography>
              </Box>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Technical Skills</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{candidate.skills.join(' · ')}</Typography>
              </Box>
            </Box>
          )}

          {tab === 2 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {!isMainAdmin && (
                <FileUploadField
                  label="Upload Additional Resume or Portfolio Document"
                  onFileSelected={(fn) => {
                    uploadCandidateDocument(candidate.id, fn, 'Resume');
                    showToast(`Uploaded ${fn}`, 'success');
                  }}
                />
              )}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {candidate.documents.map((doc) => (
                  <Box
                    key={doc.id}
                    sx={{
                      p: 1.5,
                      borderRadius: '8px',
                      border: '1px solid var(--color-border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <DescriptionOutlinedIcon sx={{ color: 'var(--color-primary)' }} />
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{doc.name}</Typography>
                        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                          {doc.type} · {doc.size} · Uploaded {formatDateOnly(doc.uploadedAt)} by {doc.uploadedBy}
                        </Typography>
                      </Box>
                    </Box>
                    {doc.type === 'Resume' ? (
                      <Button
                        size="small"
                        variant="outlined"
                        component="a"
                        href="/dummy-resume.pdf"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open Resume
                      </Button>
                    ) : (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => showToast(`${doc.name} is not available for preview`, 'info')}
                      >
                        Preview
                      </Button>
                    )}
                  </Box>
                ))}
              </Box>
            </Box>
          )}

          {tab === 3 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              {candEvals.length === 0 ? (
                <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>No evaluation records yet.</Typography>
              ) : (
                candEvals.map((ev) => (
                  <Box key={ev.id} sx={{ p: 2, borderRadius: '8px', border: '1px solid var(--color-border)' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
                      <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
                        {ev.id} — {ev.appliedPosition}
                      </Typography>
                      <StatusBadge status={ev.status} />
                    </Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
                      Evaluator: {ev.evaluatorName || 'Unassigned'} · Scheduled: {formatDateTime(ev.scheduledStart, ev.timezone)}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-muted)', display: 'block', mt: 0.5 }}>
                      {ev.instructions}
                    </Typography>
                  </Box>
                ))
              )}
            </Box>
          )}

          {tab === 4 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {candFeedbacks.map((fb) => {
                const latest = fb.versions[fb.versions.length - 1];
                return (
                  <Box key={fb.id} sx={{ p: 2, borderRadius: '8px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-subtle)' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        Feedback {fb.id} (v{fb.currentVersion}) — {latest.recommendation}
                      </Typography>
                      <StatusBadge status={fb.status} />
                    </Box>
                    <Typography variant="body2" sx={{ mb: 1 }}>
                      Overall Rating: <strong className="tabular-nums">{latest.overallRating} / 5.0</strong> · By {fb.evaluatorName}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-muted)', display: 'block' }}>
                      <strong>Strengths:</strong> {latest.strengths}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-muted)', display: 'block', mt: 0.5 }}>
                      <strong>Areas of Improvement:</strong> {latest.areasOfImprovement}
                    </Typography>
                  </Box>
                );
              })}

              {candReports.map((rpt) => (
                <Box
                  key={rpt.id}
                  sx={{
                    p: 2,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{rpt.title}</Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                      {rpt.id} · v{rpt.version} · {formatDateTime(rpt.generatedAt)}
                    </Typography>
                  </Box>
                  <Button size="small" variant="contained" onClick={() => setPreviewReport(rpt)}>
                    Preview & Download
                  </Button>
                </Box>
              ))}

              <SubmittedEvaluationOutputs candidateId={candidate.id} compact />
            </Box>
          )}

          {tab === 5 && (
            <ActivityTimeline
              items={[
                ...candLogs.map((l) => ({
                  id: l.id,
                  title: l.action,
                  subtitle: l.details,
                  actor: l.userName,
                  timestamp: l.timestamp,
                  tone: 'forest' as const,
                })),
                {
                  id: 'created-evt',
                  title: 'Candidate Profile Created',
                  subtitle: <>Added to <ClientName name={candidate.clientName} /> pipeline ({candidate.market})</>,
                  actor: candidate.recruiterName,
                  timestamp: candidate.createdDate,
                  tone: 'success',
                },
              ]}
            />
          )}
        </Box>
      </Paper>

      <ReportPreviewModal report={previewReport} onClose={() => setPreviewReport(null)} />
    </PageTransition>
  );
};
