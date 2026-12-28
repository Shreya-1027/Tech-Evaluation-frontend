import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  Paper,
  Slider,
  Typography,
} from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { interviewsApi, transcriptsApi } from '../services/apiClient';
import { TranscriptBundleDto } from '../types';

type RecordingUtterance = {
  speakerName: string;
  speakerRole: string;
  text: string;
  startSecs: number;
  endSecs: number;
};

function parseClock(value: string | undefined): number {
  if (!value) return 0;
  const parts = value.split(':').map((part) => Number(part));
  if (parts.some((part) => Number.isNaN(part))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function formatClock(totalSecs: number): string {
  const safe = Math.max(0, Math.floor(totalSecs));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

interface InterviewRecordingPlayerProps {
  interviewId: string;
  candidateId: string;
  candidateName: string;
}

export const InterviewRecordingPlayer: React.FC<InterviewRecordingPlayerProps> = ({
  interviewId,
  candidateId,
  candidateName,
}) => {
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recordingUrl, setRecordingUrl] = useState('');
  const [transcript, setTranscript] = useState<TranscriptBundleDto | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSecs, setCurrentSecs] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    void Promise.all([
      interviewsApi.list().catch(() => ({ interviews: [] })),
      transcriptsApi.get(interviewId).catch(() => ({ transcript: null })),
    ])
      .then(([interviewResult, transcriptResult]) => {
        if (cancelled) return;
        const interview = (interviewResult.interviews || []).find((row) => row.id === interviewId);
        if (interview && String(interview.candidateId || '') !== candidateId) {
          setError('The recording does not belong to this candidate and interview.');
          setRecordingUrl('');
          setTranscript(null);
          return;
        }
        const nextTranscript = transcriptResult.transcript;
        const recording = nextTranscript?.recordings?.[0];
        if (recording?.id) {
          void transcriptsApi.downloadRecording(interviewId, recording.id)
            .then((blob) => {
              if (!cancelled) setRecordingUrl(URL.createObjectURL(blob));
            })
            .catch(() => {
              if (!cancelled) setRecordingUrl('');
            });
        } else {
          setRecordingUrl('');
        }
        if (nextTranscript && String(nextTranscript.candidate_id || candidateId) !== candidateId) {
          setError('The recording does not belong to this candidate and interview.');
          setTranscript(null);
          return;
        }
        setTranscript(nextTranscript);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load the interview recording.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [candidateId, interviewId]);

  const utterances = useMemo<RecordingUtterance[]>(() => {
    const rows = transcript?.rawUtterances || [];
    return rows.map((row) => ({
      speakerName: row.speakerName,
      speakerRole: row.speakerRole,
      text: row.text,
      startSecs: parseClock(row.startTime),
      endSecs: parseClock(row.endTime) || parseClock(row.startTime) + 8,
    }));
  }, [transcript]);

  const durationSecs = useMemo(() => {
    if (utterances.length) return Math.max(...utterances.map((row) => row.endSecs), 1);
    return Number(transcript?.duration_mins || 0) * 60;
  }, [transcript, utterances]);

  const activeUtterance = utterances.find((row) => currentSecs >= row.startSecs && currentSecs < row.endSecs) || null;

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
  };

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => {
    stopTimer();
    stopSpeech();
  }, []);

  const speakFrom = (secs: number) => {
    stopSpeech();
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const remaining = utterances.filter((row) => row.endSecs > secs);
    remaining.forEach((row) => {
      const utterance = new SpeechSynthesisUtterance(`${row.speakerName}. ${row.text}`);
      utterance.rate = 1;
      window.speechSynthesis.speak(utterance);
    });
  };

  const startTranscriptPlayback = (fromSecs: number) => {
    stopTimer();
    setCurrentSecs(fromSecs);
    speakFrom(fromSecs);
    setPlaying(true);
    timerRef.current = window.setInterval(() => {
      setCurrentSecs((prev) => {
        const next = prev + 0.25;
        if (next >= durationSecs) {
          stopTimer();
          stopSpeech();
          setPlaying(false);
          return durationSecs;
        }
        return next;
      });
    }, 250);
  };

  const handlePlayPause = () => {
    if (recordingUrl && mediaRef.current) {
      if (mediaRef.current.paused) {
        void mediaRef.current.play();
        setPlaying(true);
      } else {
        mediaRef.current.pause();
        setPlaying(false);
      }
      return;
    }
    if (playing) {
      stopTimer();
      stopSpeech();
      setPlaying(false);
      return;
    }
    startTranscriptPlayback(currentSecs >= durationSecs ? 0 : currentSecs);
  };

  const handleSeek = (value: number) => {
    setCurrentSecs(value);
    if (recordingUrl && mediaRef.current) {
      mediaRef.current.currentTime = value;
      return;
    }
    if (playing) startTranscriptPlayback(value);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }} role="status" aria-label="Loading interview recording">
        <CircularProgress size={28} />
      </Box>
    );
  }

  if (error) {
    return <Alert severity="error">{error}</Alert>;
  }

  const unavailable = !recordingUrl && utterances.length === 0 && !(transcript?.questions || []).length;

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: '12px' }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 0.5 }}>
        Complete Interview Recording
      </Typography>
      <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 1.5 }}>
        {candidateName} · {interviewId}
      </Typography>
      {unavailable ? (
        <Alert severity="info">The interview recording is unavailable for this candidate.</Alert>
      ) : (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          {recordingUrl ? (
            recordingUrl.match(/\.(mp3|wav|m4a|ogg)(\?|$)/i) ? (
              <audio
                ref={(node) => {
                  mediaRef.current = node;
                }}
                src={recordingUrl}
                controls
                style={{ width: '100%' }}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={(event) => setCurrentSecs(event.currentTarget.currentTime)}
              />
            ) : (
              <video
                ref={(node) => {
                  mediaRef.current = node;
                }}
                src={recordingUrl}
                controls
                style={{ width: '100%', maxHeight: 360, background: '#000', borderRadius: 8 }}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={(event) => setCurrentSecs(event.currentTarget.currentTime)}
              />
            )
          ) : (
            <Box sx={{ p: 1.5, borderRadius: '10px', background: 'var(--color-bg-subtle)' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <IconButton color="primary" onClick={handlePlayPause} aria-label={playing ? 'Pause recording' : 'Play recording'}>
                  {playing ? <PauseIcon /> : <PlayArrowIcon />}
                </IconButton>
                <Typography variant="caption" sx={{ minWidth: 92 }}>
                  {formatClock(currentSecs)} / {formatClock(durationSecs)}
                </Typography>
                <Slider
                  size="small"
                  min={0}
                  max={durationSecs || 1}
                  step={0.25}
                  value={Math.min(currentSecs, durationSecs || 1)}
                  onChange={(_, value) => handleSeek(Array.isArray(value) ? value[0] : value)}
                  aria-label="Seek interview recording"
                />
              </Box>
              <Typography variant="body2" sx={{ mt: 1 }}>
                {activeUtterance
                  ? `${activeUtterance.speakerName}: ${activeUtterance.text}`
                  : 'Play the recording to review the previous interview.'}
              </Typography>
            </Box>
          )}
          {utterances.length > 0 && (
            <Box sx={{ display: 'grid', gap: 1, maxHeight: 280, overflow: 'auto' }}>
              {utterances.map((row, index) => (
                <Button
                  key={`${row.startSecs}-${index}`}
                  onClick={() => handleSeek(row.startSecs)}
                  sx={{
                    justifyContent: 'flex-start',
                    textAlign: 'left',
                    textTransform: 'none',
                    border: '1px solid var(--color-border)',
                    borderRadius: '10px',
                    px: 1.25,
                    py: 1,
                    background: activeUtterance === row ? 'var(--color-primary-soft-bg)' : 'transparent',
                  }}
                >
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>
                      {formatClock(row.startSecs)} · {row.speakerName}
                    </Typography>
                    <Typography variant="body2">{row.text}</Typography>
                  </Box>
                </Button>
              ))}
            </Box>
          )}
        </Box>
      )}
    </Paper>
  );
};
