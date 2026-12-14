import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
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
import MicNoneOutlinedIcon from '@mui/icons-material/MicNoneOutlined';
import StopCircleOutlinedIcon from '@mui/icons-material/StopCircleOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import SubdirectoryArrowRightIcon from '@mui/icons-material/SubdirectoryArrowRight';
import { useSearchParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { transcriptsApi } from '../../services/apiClient';
import { TranscriptBundleDto, TranscriptQuestionDto } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';

interface TranscriptsPageProps {
  embeddedInterviewId?: string;
}

export const TranscriptsPage: React.FC<TranscriptsPageProps> = ({ embeddedInterviewId }) => {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [transcripts, setTranscripts] = useState<TranscriptBundleDto[]>([]);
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

  // Add Manual Question / Follow-Up modal
  const [addOpen, setAddOpen] = useState(false);
  const [newParentId, setNewParentId] = useState<string>('');
  const [newQText, setNewQText] = useState('');
  const [newQTs, setNewQTs] = useState('00:08:15');
  const [newAText, setNewAText] = useState('');

  // Diarized Utterance Capture / Live Speech
  const [captureOpen, setCaptureOpen] = useState(false);
  const [speakerRole, setSpeakerRole] = useState<'evaluator' | 'candidate'>('evaluator');
  const [utteranceText, setUtteranceText] = useState('');
  const [liveUtterances, setLiveUtterances] = useState<
    Array<{ speakerRole: 'evaluator' | 'candidate'; speakerName: string; text: string; startTime: string; endTime: string; isFollowUp?: boolean }>
  >([]);
  const [listening, setListening] = useState(false);

  const loadTranscripts = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      if (embeddedInterviewId) {
        const res = await transcriptsApi.get(embeddedInterviewId);
        setTranscripts(res?.transcript ? [res.transcript] : []);
        setSelectedInterviewId(embeddedInterviewId);
      } else {
        const res = await transcriptsApi.list(searchQuery.trim() || undefined);
        const records = Array.isArray(res?.transcripts) ? res.transcripts : [];
        setTranscripts(records);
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
  }, [embeddedInterviewId, searchParams, searchQuery, showToast]);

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
      setLiveUtterances(
        Array.isArray(activeTranscript.rawUtterances)
          ? activeTranscript.rawUtterances.map((u) => ({ ...u }))
          : []
      );
    }
  }, [activeTranscript?.id]);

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

  const handleAppendUtterance = (isFollowUp = false) => {
    if (!utteranceText.trim() || !activeTranscript) return;
    const sec = liveUtterances.length * 25 + 10;
    const fmt = (s: number) => {
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `00:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    };
    const speakerName =
      speakerRole === 'evaluator'
        ? activeTranscript.evaluator_name || currentUser?.name || 'Evaluator'
        : activeTranscript.candidate_name;
    setLiveUtterances((prev) => [
      ...prev,
      {
        speakerRole,
        speakerName,
        text: utteranceText.trim(),
        startTime: fmt(sec),
        endTime: fmt(sec + 18),
        isFollowUp,
      },
    ]);
    setUtteranceText('');
    setSpeakerRole((prev) => (prev === 'evaluator' ? 'candidate' : 'evaluator'));
  };

  const handleStartBrowserMic = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      showToast('Browser Web Speech API is unavailable here; add utterances directly or upload audio.', 'info');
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
    setListening(true);
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      if (last?.[0]?.transcript) {
        setUtteranceText((prev) => (prev ? `${prev} ${last[0].transcript}` : last[0].transcript));
      }
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleProcessUtterances = async (finalize = false) => {
    if (!activeTranscript) return;
    if (!consentObtained) {
      showToast('Confirm participant consent before processing transcription.', 'error');
      return;
    }
    if (liveUtterances.length === 0) {
      showToast('Add at least one spoken utterance first.', 'error');
      return;
    }
    try {
      const res = await transcriptsApi.processUtterances(activeTranscript.interview_id, {
        utterances: liveUtterances,
        provider: sttProvider,
        consentObtained,
        finalize,
      });
      replaceTranscript(res.transcript);
      showToast(`Generated structured Q&A transcript (${res.transcript.questions.length} questions)`, 'success');
      setCaptureOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Transcription processing failed', 'error');
    }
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

  const content = (
    <>
      {!embeddedInterviewId && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2.5 }}>
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
              Question-Based Interview Transcripts
            </Typography>
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
              Structured Evaluator Question & Candidate Answer records with follow-up hierarchy, timestamps, edit history, and PDF/DOCX export
            </Typography>
          </Box>
          <TextField
            size="small"
            placeholder="Search questions, answers, candidate, client..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{ minWidth: 290 }}
          />
        </Box>
      )}

      {!embeddedInterviewId && (
        <Box sx={{ mb: 2 }}>
          <DateRangeFilter
            label="Interview / Transcript Date"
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
        </Box>
      )}

      {!embeddedInterviewId && filteredTranscripts.length > 0 && (
        <Paper sx={{ p: 2, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px', display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label="Select Interview Transcript"
            value={activeTranscript?.interview_id || ''}
            onChange={(e) => setSelectedInterviewId(e.target.value)}
            sx={{ minWidth: 360 }}
          >
            {filteredTranscripts.map((t) => (
              <MenuItem key={t.interview_id} value={t.interview_id}>
                {t.interview_id} — {t.candidate_name} ({t.client_name}) · {t.questions.length} Qs [{t.status}]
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
            {searchQuery.trim() ? 'No interview transcripts match your search.' : 'No interview transcripts or interview records are available.'}
          </Typography>
        </Paper>
      ) : (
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
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                Evaluator: <strong>{activeTranscript.evaluator_name || 'Unassigned'}</strong> · Client:{' '}
                <strong>{activeTranscript.client_name}</strong> · Date:{' '}
                <strong>{activeTranscript.scheduled_start ? formatDateTime(activeTranscript.scheduled_start) : 'Unscheduled'}</strong> · Duration:{' '}
                <strong>{activeTranscript.duration_mins} mins</strong> · Provider: <strong>{activeTranscript.provider}</strong>
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              <Button size="small" variant="outlined" startIcon={<MicNoneOutlinedIcon />} onClick={() => setCaptureOpen(true)}>
                Transcribe / Process Speech
              </Button>
              {activeTranscript.status !== 'Finalized' && (
                <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setAddOpen(true)}>
                  Add Question
                </Button>
              )}
              <Button size="small" variant="outlined" startIcon={<DownloadOutlinedIcon />} onClick={() => handleDownload('pdf')}>
                PDF
              </Button>
              <Button size="small" variant="outlined" startIcon={<DownloadOutlinedIcon />} onClick={() => handleDownload('docx')}>
                DOCX
              </Button>
              {activeTranscript.status !== 'Finalized' && (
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
                  <TableCell sx={{ fontWeight: 700, width: 70 }} align="right">Edit</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {activeTranscript.questions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'var(--color-text-secondary)' }}>
                      No questions captured yet. Use "Transcribe / Process Speech" or "Add Question" to build the structured Q&A transcript.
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
                        <TableCell align="right">
                          <Tooltip title="Edit question or answer">
                            <IconButton size="small" onClick={() => openEditModal(q)}>
                              <EditOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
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
      )}

      {/* Edit Q&A Dialog */}
      <Dialog open={Boolean(editTarget)} onClose={() => setEditTarget(null)} maxWidth="sm" fullWidth>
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
      </Dialog>

      {/* Add Question / Follow-Up Dialog */}
      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="sm" fullWidth>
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
            <TextField label="Evaluator's Question" multiline minRows={2} value={newQText} onChange={(e) => setNewQText(e.target.value)} required />
            <TextField label="Candidate's Answer (Optional)" multiline minRows={3} value={newAText} onChange={(e) => setNewAText(e.target.value)} />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Add to Transcript</Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Live Speech / Diarized Q&A Extraction Studio */}
      <Dialog open={captureOpen} onClose={() => setCaptureOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Automated Question-Based Transcription Engine</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', justifyContent: 'space-between' }}>
            <FormControlLabel
              control={<Checkbox checked={consentObtained} onChange={(e) => setConsentObtained(e.target.checked)} />}
              label="Participant recording & transcription consent obtained"
            />
            <TextField select size="small" label="STT Engine" value={sttProvider} onChange={(e) => setSttProvider(e.target.value)} sx={{ minWidth: 220 }}>
              <MenuItem value="diarized-engine">Diarized Conversation Engine</MenuItem>
              <MenuItem value="deepgram">Deepgram (Nova-2)</MenuItem>
              <MenuItem value="openai">OpenAI Speech-to-Text</MenuItem>
              <MenuItem value="azure">Azure Speech Services</MenuItem>
            </TextField>
          </Box>

          <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
            <TextField
              select
              size="small"
              label="Speaker"
              value={speakerRole}
              onChange={(e) => setSpeakerRole(e.target.value as 'evaluator' | 'candidate')}
              sx={{ minWidth: 140 }}
            >
              <MenuItem value="evaluator">Evaluator</MenuItem>
              <MenuItem value="candidate">Candidate</MenuItem>
            </TextField>
            <TextField
              fullWidth
              size="small"
              label="Spoken Utterance (or capture via microphone)"
              value={utteranceText}
              onChange={(e) => setUtteranceText(e.target.value)}
            />
            <Tooltip title="Capture from microphone">
              <IconButton color={listening ? 'error' : 'primary'} onClick={handleStartBrowserMic}>
                {listening ? <StopCircleOutlinedIcon /> : <MicNoneOutlinedIcon />}
              </IconButton>
            </Tooltip>
            <Button variant="outlined" onClick={() => handleAppendUtterance(false)} sx={{ whiteSpace: 'nowrap' }}>
              Add Turn
            </Button>
            {speakerRole === 'evaluator' && activeTranscript?.status !== 'Finalized' && (
              <Button variant="outlined" color="secondary" onClick={() => handleAppendUtterance(true)} sx={{ whiteSpace: 'nowrap' }}>
                Add Follow-Up
              </Button>
            )}
          </Box>

          <Paper variant="outlined" sx={{ maxHeight: 220, overflowY: 'auto', p: 1.5, backgroundColor: 'var(--color-bg-subtle)' }}>
            {liveUtterances.length === 0 ? (
              <Typography variant="caption" color="text.secondary">
                No utterances queued yet. Add evaluator questions, non-question comments, follow-ups, and candidate answers to extract structured Q&A pairs.
              </Typography>
            ) : (
              liveUtterances.map((u, idx) => (
                <Typography key={idx} variant="caption" sx={{ display: 'block', mb: 0.75 }}>
                  <strong style={{ color: u.speakerRole === 'evaluator' ? 'var(--color-primary)' : 'inherit' }}>
                    [{u.startTime}] {u.speakerName} ({u.speakerRole}{u.isFollowUp ? ' · follow-up' : ''}):
                  </strong>{' '}
                  {u.text}
                </Typography>
              ))
            )}
          </Paper>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setCaptureOpen(false)}>Close</Button>
          <Button variant="outlined" onClick={() => handleProcessUtterances(false)}>
            Extract Q&A Draft
          </Button>
          <Button variant="contained" onClick={() => handleProcessUtterances(true)}>
            Extract & Finalize
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );

  return embeddedInterviewId ? content : <PageTransition>{content}</PageTransition>;
};
