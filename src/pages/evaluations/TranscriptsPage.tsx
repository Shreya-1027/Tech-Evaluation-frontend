import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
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
  IconButton,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import MicNoneOutlinedIcon from '@mui/icons-material/MicNoneOutlined';
import StopCircleOutlinedIcon from '@mui/icons-material/StopCircleOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import SubdirectoryArrowRightIcon from '@mui/icons-material/SubdirectoryArrowRight';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { interviewsApi, transcriptsApi } from '../../services/apiClient';
import { TranscriptBundleDto, TranscriptQuestionDto } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { ExportMenu } from '../../components/ExportMenu';
import { exportRows } from '../../utils/exportData';

interface TranscriptsPageProps {
  embeddedInterviewId?: string;
  allowAdminEditing?: boolean;
}

export const TranscriptsPage: React.FC<TranscriptsPageProps> = ({ embeddedInterviewId, allowAdminEditing = false }) => {
  const { currentUser } = useAuth();
  const isEvaluator = currentUser?.role === UserRole.EVALUATOR;
  const readOnly = currentUser?.role === UserRole.EVALUATOR_ADMIN && !allowAdminEditing;
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [transcripts, setTranscripts] = useState<TranscriptBundleDto[]>([]);
  const [notesByInterviewId, setNotesByInterviewId] = useState<Record<string, string>>({});
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [selectedInterviewId, setSelectedInterviewId] = useState<string>(
    embeddedInterviewId || searchParams.get('interviewId') || ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [consentObtained, setConsentObtained] = useState(true);
  const [sttProvider, setSttProvider] = useState('diarized-engine');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');

  // Edit Question / Answer modal
  const [editTarget, setEditTarget] = useState<TranscriptQuestionDto | null>(null);
  const [editQuestionText, setEditQuestionText] = useState('');
  const [editAnswerText, setEditAnswerText] = useState('');
  const [editStatus, setEditStatus] = useState<'Answered' | 'Unanswered' | 'Partial' | 'Clarification'>('Answered');

  // Unified Add Question / Follow-Up + Microphone Speech modal
  const [addOpen, setAddOpen] = useState(false);
  const [newParentId, setNewParentId] = useState<string>('');
  const [newQText, setNewQText] = useState('');
  const [newQTs, setNewQTs] = useState('00:08:15');
  const [newAText, setNewAText] = useState('');
  const [listeningTarget, setListeningTarget] = useState<'question' | 'answer' | null>(null);

  const loadTranscripts = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      if (embeddedInterviewId) {
        const res = await transcriptsApi.get(embeddedInterviewId);
        setTranscripts(res?.transcript ? [res.transcript] : []);
        setSelectedInterviewId(embeddedInterviewId);
      } else {
        const [res, intRes] = await Promise.all([
          transcriptsApi.list(searchQuery.trim() || undefined),
          isEvaluator ? interviewsApi.list().catch(() => null) : Promise.resolve(null),
        ]);
        const records = Array.isArray(res?.transcripts) ? res.transcripts : [];
        setTranscripts(records);
        if (intRes && Array.isArray(intRes.interviews)) {
          const nextNotes: Record<string, string> = {};
          for (const iv of intRes.interviews) {
            nextNotes[iv.id] = iv.notes || '';
          }
          setNotesByInterviewId(nextNotes);
        }
        if (records.length > 0) {
          const requested = searchParams.get('interviewId');
          setSelectedInterviewId((prev) =>
            requested && records.some((t) => t.interview_id === requested)
              ? requested
              : prev && records.some((t) => t.interview_id === prev)
              ? prev
              : records[0].interview_id
          );
        } else {
          setSelectedInterviewId('');
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load transcripts';
      setLoadError(message);
      setTranscripts([]);
      showToast(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [embeddedInterviewId, isEvaluator, searchParams, searchQuery, showToast]);

  useEffect(() => {
    void loadTranscripts();
  }, [loadTranscripts]);

  const filteredTranscripts = useMemo(
    () => transcripts.filter((t) => {
      const dateValue = t.scheduled_start || t.created_at;
      const date = dateValue ? dateValue.slice(0, 10) : '';
      return (!appliedFromDate || (date && date >= appliedFromDate)) &&
        (!appliedToDate || (date && date <= appliedToDate));
    }),
    [transcripts, appliedFromDate, appliedToDate]
  );

  const activeTranscript = useMemo(
    () => filteredTranscripts.find((t) => t.interview_id === selectedInterviewId) || filteredTranscripts[0] || null,
    [filteredTranscripts, selectedInterviewId]
  );

  useEffect(() => {
    if (activeTranscript) {
      setConsentObtained(Boolean(activeTranscript.consentObtained));
      setNotesDraft(notesByInterviewId[activeTranscript.interview_id] || '');
    } else {
      setNotesDraft('');
    }
  }, [activeTranscript?.id, activeTranscript?.interview_id, notesByInterviewId]);

  const handleSaveNotes = async () => {
    if (!activeTranscript) return;
    setSavingNotes(true);
    try {
      const res = await interviewsApi.updateNotes(activeTranscript.interview_id, notesDraft);
      const updatedNotes = res?.interview?.notes ?? notesDraft;
      setNotesByInterviewId((prev) => ({ ...prev, [activeTranscript.interview_id]: updatedNotes }));
      showToast('Evaluator notes saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save notes', 'error');
    } finally {
      setSavingNotes(false);
    }
  };

  const replaceTranscript = (updated: TranscriptBundleDto) => {
    setTranscripts((prev) => prev.map((t) => (t.interview_id === updated.interview_id ? updated : t)));
  };

  const openEditModal = (q: TranscriptQuestionDto) => {
    setEditTarget(q);
    setEditQuestionText(q.questionText);
    setEditAnswerText(q.answer?.answerText || '');
    setEditStatus(q.status);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTranscript || !editTarget) return;
    try {
      const res = await transcriptsApi.editQuestion(activeTranscript.interview_id, editTarget.id, {
        questionText: editQuestionText.trim(),
        answerText: editAnswerText.trim(),
        status: editStatus,
      });
      replaceTranscript(res.transcript);
      showToast(`Saved correction to Q${editTarget.questionNumber} (original text preserved in edit history)`, 'success');
      setEditTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save correction', 'error');
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTranscript || !newQText.trim()) return;
    try {
      const res = await transcriptsApi.addQuestion(activeTranscript.interview_id, {
        questionText: newQText.trim(),
        questionTimestamp: newQTs,
        parentQuestionId: newParentId || null,
        answerText: newAText.trim() || undefined,
      });
      replaceTranscript(res.transcript);
      showToast(newParentId ? 'Follow-up question added' : 'Question added', 'success');
      setNewQText('');
      setNewAText('');
      setNewParentId('');
      setAddOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add question', 'error');
    }
  };

  const handleStartBrowserMic = (target: 'question' | 'answer') => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      showToast('Browser Web Speech API is unavailable here; type the text directly.', 'info');
      return;
    }

    const rec = new SpeechRec() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: (ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    setListeningTarget(target);
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      const spoken = last?.[0]?.transcript;
      if (!spoken) return;
      if (target === 'question') {
        setNewQText((prev) => (prev ? `${prev} ${spoken}` : spoken));
      } else {
        setNewAText((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onend = () => setListeningTarget(null);
    rec.start();
  };

  const handleFinalize = async () => {
    if (!activeTranscript) return;
    try {
      const res = await transcriptsApi.finalize(activeTranscript.interview_id);
      replaceTranscript(res.transcript);
      showToast('Interview transcript finalized and locked against interview record', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to finalize transcript', 'error');
    }
  };

  const handleDownload = async (format: 'pdf' | 'docx') => {
    if (!activeTranscript) return;
    try {
      const blob = await transcriptsApi.downloadExport(activeTranscript.interview_id, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeTranscript.candidate_name.replace(/\s+/g, '_')}_${activeTranscript.interview_id}_Transcript.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${format.toUpperCase()} transcript`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}`, 'error');
    }
  };

  const handleExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    if (format !== 'xlsx') {
      return handleDownload(format);
    }
    if (!activeTranscript) return;
    try {
      exportRows(
        `${activeTranscript.candidate_name}_${activeTranscript.interview_id}_Transcript`,
        activeTranscript.questions.map((question) => ({
          'Question Number': question.questionNumber,
          Timestamp: question.questionTimestamp,
          Question: question.questionText,
          Answer: question.answer?.answerText || '',
          Status: question.status,
          'Parent Question ID': question.parentQuestionId,
          'Original Question': question.originalText,
          'Edited': question.isEdited,
        })),
        format
      );
      showToast('Downloaded Excel transcript', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to export Excel transcript', 'error');
    }
  };

  const content = (
    <>
      {!embeddedInterviewId && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2.5 }}>
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
              {isEvaluator || currentUser?.role === UserRole.EVALUATOR_ADMIN
                ? 'Question-Based Evaluator Transcripts'
                : 'Question-Based Interview Transcripts'}
            </Typography>
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
              Structured Evaluator Question & Candidate Answer records with follow-up hierarchy, timestamps, edit history, and PDF/DOCX export
            </Typography>
          </Box>
          {!isEvaluator && (
            <TextField
              size="small"
              placeholder="Search questions, answers, candidate, client..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              sx={{ minWidth: 290 }}
            />
          )}
        </Box>
      )}

      {!embeddedInterviewId && (
        <Box sx={{ mb: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
          <DateRangeFilter
            autoApply={isEvaluator}
            clearIcon={isEvaluator ? <SyncOutlinedIcon fontSize="small" /> : undefined}
            clearTooltip="Reset Date Filter"
            label={
              isEvaluator
                ? ''
                : currentUser?.role === UserRole.EVALUATOR_ADMIN
                  ? 'Evaluation / Transcript Date'
                  : 'Interview / Transcript Date'
            }
            appliedFrom={appliedFromDate}
            appliedTo={appliedToDate}
            onApply={(from, to) => {
              setAppliedFromDate(from);
              setAppliedToDate(to);
            }}
            onClear={() => {
              setAppliedFromDate('');
              setAppliedToDate('');
            }}
          />
          {isEvaluator && filteredTranscripts.length > 0 && (
            <TextField
              select
              size="small"
              label="Select Evaluator Transcript"
              value={activeTranscript?.interview_id || ''}
              onChange={(e) => setSelectedInterviewId(e.target.value)}
              sx={{ minWidth: 340, flex: '1 1 320px', maxWidth: 460 }}
            >
              {filteredTranscripts.map((t) => (
                <MenuItem key={t.interview_id} value={t.interview_id}>
                  {t.interview_id} — {t.candidate_name} (<ClientName name={t.client_name} />) · {t.questions.length} Qs [{t.status}]
                </MenuItem>
              ))}
            </TextField>
          )}
        </Box>
      )}

      {!embeddedInterviewId && !isEvaluator && filteredTranscripts.length > 0 && (
        <Paper sx={{ p: 2, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px', display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label={
              currentUser?.role === UserRole.EVALUATOR_ADMIN
                ? 'Select Evaluation Transcript'
                : 'Select Interview Transcript'
            }
            value={activeTranscript?.interview_id || ''}
            onChange={(e) => setSelectedInterviewId(e.target.value)}
            sx={{ minWidth: 360 }}
          >
            {filteredTranscripts.map((t) => (
              <MenuItem key={t.interview_id} value={t.interview_id}>
                {t.interview_id} — {t.candidate_name} (<ClientName name={t.client_name} />) · {t.questions.length} Qs [{t.status}]
              </MenuItem>
            ))}
          </TextField>
        </Paper>
      )}

      {loading ? (
        <Paper sx={{ p: 4, textAlign: 'center', border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <CircularProgress size={28} />
          <Typography color="text.secondary" sx={{ mt: 1.5 }}>Loading interview transcripts...</Typography>
        </Paper>
      ) : loadError ? (
        <Alert severity="error" sx={{ borderRadius: '10px' }} action={
          <Button color="inherit" size="small" onClick={() => void loadTranscripts()}>
            Retry
          </Button>
        }>
          {loadError}
        </Alert>
      ) : !activeTranscript ? (
        <Paper sx={{ p: 4, textAlign: 'center', border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography color="text.secondary">
            {searchQuery.trim() ? 'No transcripts match your search.' : 'No transcripts or evaluator records are available.'}
          </Typography>
        </Paper>
      ) : (() => {
        const transcriptCard = (
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          {/* Interview Metadata Header */}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 2 }}>
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {activeTranscript.candidate_name} — {activeTranscript.applied_position}
                </Typography>
                <StatusBadge status={activeTranscript.status} />
                {activeTranscript.consentObtained && (
                  <Chip size="small" color="success" variant="outlined" label="Consent Verified" />
                )}
              </Box>
              {currentUser?.role !== UserRole.EVALUATOR_ADMIN && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  Evaluator: <strong>{activeTranscript.evaluator_name || 'Unassigned'}</strong> · Client:{' '}
                  <strong><ClientName name={activeTranscript.client_name} /></strong> · Date:{' '}
                  <strong>{activeTranscript.scheduled_start ? formatDateTime(activeTranscript.scheduled_start) : 'Unscheduled'}</strong> · Duration:{' '}
                  <strong>{activeTranscript.duration_mins} mins</strong> · Provider: <strong>{activeTranscript.provider}</strong>
                </Typography>
              )}
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {!readOnly && <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setAddOpen(true)}>
                Add Question / Follow-Up
              </Button>}
              {currentUser?.role === UserRole.EVALUATOR_ADMIN ? (
                <ExportMenu onExport={handleExport} />
              ) : (
                <>
                  <Button size="small" variant="outlined" startIcon={<DownloadOutlinedIcon />} onClick={() => handleDownload('pdf')}>
                    PDF
                  </Button>
                  <Button size="small" variant="outlined" startIcon={<DownloadOutlinedIcon />} onClick={() => handleDownload('docx')}>
                    DOCX
                  </Button>
                </>
              )}
              {!readOnly && activeTranscript.status !== 'Finalized' && (
                <Button size="small" variant="contained" startIcon={<CheckCircleOutlineIcon />} onClick={handleFinalize}>
                  Finalize
                </Button>
              )}
            </Box>
          </Box>

          <Divider sx={{ mb: 2 }} />

          {/* Structured Question & Answer Table */}
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                  <TableCell sx={{ fontWeight: 700, width: 90 }}>Q. No.</TableCell>
                  <TableCell sx={{ fontWeight: 700, width: 105 }}>Timestamp</TableCell>
                  <TableCell sx={{ fontWeight: 700, width: '34%' }}>Evaluator's Question</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Candidate's Answer</TableCell>
                  <TableCell sx={{ fontWeight: 700, width: 110 }}>Status</TableCell>
                  {!readOnly && <TableCell sx={{ fontWeight: 700, width: 70 }} align="right">Edit</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {activeTranscript.questions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={readOnly ? 5 : 6} align="center" sx={{ py: 4, color: 'var(--color-text-secondary)' }}>
                      No questions captured yet. Use "Add Question / Follow-Up" to build the structured Q&amp;A transcript.
                    </TableCell>
                  </TableRow>
                ) : (
                  activeTranscript.questions.map((q) => {
                    const isFollowUp = Boolean(q.parentQuestionId);
                    return (
                      <TableRow key={q.id} hover sx={{ backgroundColor: isFollowUp ? 'var(--color-bg-subtle)' : 'inherit' }}>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, pl: isFollowUp ? 1.5 : 0 }}>
                            {isFollowUp && <SubdirectoryArrowRightIcon sx={{ fontSize: 15, color: 'var(--color-primary)' }} />}
                            <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
                              {q.questionNumber}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" className="font-mono-tabular" color="text.secondary">
                            {q.questionTimestamp}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {q.questionText}
                          </Typography>
                          {q.isEdited && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                              Edited (original preserved)
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {q.answer ? (
                            <Box>
                              <Typography variant="body2">{q.answer.answerText}</Typography>
                              <Typography variant="caption" className="font-mono-tabular" color="text.secondary">
                                [{q.answer.answerStartTimestamp} – {q.answer.answerEndTimestamp} · {q.answer.answerDurationSecs}s]
                                {q.answer.isEdited ? ' · Edited' : ''}
                              </Typography>
                            </Box>
                          ) : (
                            <Typography variant="caption" color="error" sx={{ fontWeight: 600 }}>
                              No candidate answer recorded
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={q.status === 'Answered' ? 'Completed' : q.status === 'Unanswered' ? 'Cancelled' : 'Under Review'} />
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                            {q.status}
                          </Typography>
                        </TableCell>
                        {!readOnly && <TableCell align="right">
                          <Tooltip title="Edit question or answer">
                            <IconButton size="small" onClick={() => openEditModal(q)}>
                              <EditOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {activeTranscript.editHistory.length > 0 && (
            <Alert severity="info" sx={{ mt: 2, borderRadius: '8px' }}>
              <strong>Edit History ({activeTranscript.editHistory.length} revisions):</strong> Original STT text is preserved alongside all manual evaluator corrections.
            </Alert>
          )}
        </Paper>
        );

        if (isEvaluator && !embeddedInterviewId) {
          return (
            <Accordion
              defaultExpanded
              disableGutters
              elevation={0}
              sx={{
                border: '1px solid var(--color-border-subtle)',
                borderRadius: '8px !important',
                '&::before': { display: 'none' },
              }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Evaluator Notes &amp; Q&amp;A Transcript
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <TextField
                    label="Evaluator Notes"
                    multiline
                    minRows={2}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button size="small" variant="outlined" onClick={handleSaveNotes} disabled={savingNotes}>
                      {savingNotes ? 'Saving...' : 'Save Notes'}
                    </Button>
                  </Box>
                </Box>
                {transcriptCard}
              </AccordionDetails>
            </Accordion>
          );
        }

        return transcriptCard;
      })()}

      {/* Edit Q&A Dialog */}
      {!readOnly && <Dialog open={Boolean(editTarget)} onClose={() => setEditTarget(null)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveEdit}>
          <DialogTitle sx={{ fontWeight: 700 }}>Edit Question {editTarget?.questionNumber} & Answer</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField
              label="Evaluator's Question"
              multiline
              minRows={2}
              value={editQuestionText}
              onChange={(e) => setEditQuestionText(e.target.value)}
              required
            />
            <TextField
              label="Candidate's Answer"
              multiline
              minRows={3}
              value={editAnswerText}
              onChange={(e) => setEditAnswerText(e.target.value)}
            />
            <TextField select label="Question Status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as typeof editStatus)}>
              <MenuItem value="Answered">Answered</MenuItem>
              <MenuItem value="Unanswered">Unanswered</MenuItem>
              <MenuItem value="Partial">Partial</MenuItem>
              <MenuItem value="Clarification">Clarification</MenuItem>
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button type="submit" variant="contained">Save Correction</Button>
          </DialogActions>
        </form>
      </Dialog>}

      {/* Unified Add Question / Follow-Up + Microphone Speech Dialog */}
      {!readOnly && <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleAddQuestion}>
          <DialogTitle sx={{ fontWeight: 700 }}>Add Question or Follow-Up</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField
              select
              label="Question Type / Parent Question"
              value={newParentId}
              onChange={(e) => setNewParentId(e.target.value)}
            >
              <MenuItem value="">New Top-Level Question</MenuItem>
              {activeTranscript?.questions
                .filter((q) => !q.parentQuestionId)
                .map((q) => (
                  <MenuItem key={q.id} value={q.id}>
                    Follow-up to Q{q.questionNumber}: {q.questionText.slice(0, 60)}
                  </MenuItem>
                ))}
            </TextField>
            <TextField label="Question Timestamp (HH:MM:SS)" value={newQTs} onChange={(e) => setNewQTs(e.target.value)} required />
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
              <TextField
                fullWidth
                label="Evaluator's Question"
                multiline
                minRows={2}
                value={newQText}
                onChange={(e) => setNewQText(e.target.value)}
                required
              />
              <Tooltip title="Capture question via microphone">
                <IconButton
                  color={listeningTarget === 'question' ? 'error' : 'primary'}
                  onClick={() => handleStartBrowserMic('question')}
                  sx={{ mt: 0.5 }}
                >
                  {listeningTarget === 'question' ? <StopCircleOutlinedIcon /> : <MicNoneOutlinedIcon />}
                </IconButton>
              </Tooltip>
            </Box>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
              <TextField
                fullWidth
                label="Candidate's Answer (Optional)"
                multiline
                minRows={3}
                value={newAText}
                onChange={(e) => setNewAText(e.target.value)}
              />
              <Tooltip title="Capture answer via microphone">
                <IconButton
                  color={listeningTarget === 'answer' ? 'error' : 'primary'}
                  onClick={() => handleStartBrowserMic('answer')}
                  sx={{ mt: 0.5 }}
                >
                  {listeningTarget === 'answer' ? <StopCircleOutlinedIcon /> : <MicNoneOutlinedIcon />}
                </IconButton>
              </Tooltip>
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Add to Transcript</Button>
          </DialogActions>
        </form>
      </Dialog>}
    </>
  );

  return embeddedInterviewId ? content : <PageTransition>{content}</PageTransition>;
};
