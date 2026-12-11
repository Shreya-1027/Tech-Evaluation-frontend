import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  MenuItem,
  Paper,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useToast } from '../../../context/ToastContext';
import { adminApi } from '../../../services/apiClient';
import { MeetingPlatformType, SchedulingConfigDto } from '../../../types';

export const WorkflowSecurityTab: React.FC = () => {
  const { showToast } = useToast();

  const [config, setConfig] = useState<SchedulingConfigDto>({
    bufferMinutes: 15,
    defaultInterviewDurationMins: 60,
    skillWeight: 40,
    experienceWeight: 25,
    preferenceWeight: 15,
    availabilityWeight: 20,
    defaultMeetingPlatform: 'Zoom',
    sttProvider: 'diarized-engine',
    requireRecordingConsent: true,
    conflictLock: true,
    autoReminderHours: 24,
  });

  const [integrations, setIntegrations] = useState<{
    meetingPlatforms: Array<{
      platform: MeetingPlatformType;
      configured: boolean;
      requiredEnvVars: string[];
      missingEnvVars: string[];
      requiredScopes: string[];
      oauthFlow: string;
    }>;
    sttProviders: Array<{
      provider: string;
      label: string;
      configured: boolean;
      requiredEnvVars: string[];
      missingEnvVars: string[];
    }>;
  } | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const [cfgRes, intRes] = await Promise.all([adminApi.getConfig(), adminApi.getIntegrationsStatus()]);
      setConfig(cfgRes.config);
      setIntegrations(intRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load configuration', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const weightSum =
    Number(config.skillWeight) +
    Number(config.experienceWeight) +
    Number(config.preferenceWeight) +
    Number(config.availabilityWeight);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (weightSum !== 100) {
      showToast(`Matching weights must sum to 100% (currently ${weightSum}%).`, 'error');
      return;
    }
    try {
      const res = await adminApi.updateConfig(config);
      setConfig(res.config);
      showToast('Scheduling rules, buffer, matching weights, and integration settings saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Paper
        component="form"
        onSubmit={handleSave}
        sx={{
          p: { xs: 2.25, sm: 3 },
          border: '1px solid var(--color-border)',
          borderRadius: '10px',
          background: 'var(--color-bg-card-gloss)',
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
          Scheduling Buffer, Matching Weights & Transcription Policy
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2.5 }}>
          Configure back-to-back buffer enforcement, intelligent evaluator recommendation weights, default meeting platform, and speech-to-text settings.
        </Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2, mb: 2.5 }}>
          <TextField
            label="Buffer Between Interviews (Minutes)"
            type="number"
            slotProps={{ htmlInput: { min: 0, max: 120 } }}
            value={config.bufferMinutes}
            onChange={(e) => setConfig({ ...config, bufferMinutes: Number(e.target.value) })}
          />
          <TextField
            label="Default Interview Duration (Minutes)"
            type="number"
            slotProps={{ htmlInput: { min: 15, max: 240 } }}
            value={config.defaultInterviewDurationMins}
            onChange={(e) => setConfig({ ...config, defaultInterviewDurationMins: Number(e.target.value) })}
          />
          <TextField
            select
            label="Default Meeting Platform"
            value={config.defaultMeetingPlatform}
            onChange={(e) => setConfig({ ...config, defaultMeetingPlatform: e.target.value as MeetingPlatformType })}
          >
            <MenuItem value="Zoom">Zoom</MenuItem>
            <MenuItem value="Microsoft Teams">Microsoft Teams</MenuItem>
            <MenuItem value="Google Meet">Google Meet</MenuItem>
          </TextField>
        </Box>

        <Divider sx={{ my: 2 }} />
        <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 1.25 }}>
          Evaluator Recommendation Weights (Must sum to 100% — Current total: {weightSum}%)
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' }, gap: 2, mb: 2 }}>
          <TextField
            label="Skillset Match (%)"
            type="number"
            value={config.skillWeight}
            onChange={(e) => setConfig({ ...config, skillWeight: Number(e.target.value) })}
          />
          <TextField
            label="Experience Match (%)"
            type="number"
            value={config.experienceWeight}
            onChange={(e) => setConfig({ ...config, experienceWeight: Number(e.target.value) })}
          />
          <TextField
            label="Skillset Preference (%)"
            type="number"
            value={config.preferenceWeight}
            onChange={(e) => setConfig({ ...config, preferenceWeight: Number(e.target.value) })}
          />
          <TextField
            label="Availability (%)"
            type="number"
            value={config.availabilityWeight}
            onChange={(e) => setConfig({ ...config, availabilityWeight: Number(e.target.value) })}
          />
        </Box>

        <Divider sx={{ my: 2 }} />
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 2 }}>
          <TextField
            select
            label="Speech-to-Text Provider"
            value={config.sttProvider}
            onChange={(e) => setConfig({ ...config, sttProvider: e.target.value })}
          >
            <MenuItem value="diarized-engine">Diarized Conversation Engine (Built-in)</MenuItem>
            <MenuItem value="deepgram">Deepgram Nova-2</MenuItem>
            <MenuItem value="openai">OpenAI Speech-to-Text</MenuItem>
            <MenuItem value="azure">Azure Speech Services</MenuItem>
          </TextField>
          <TextField
            label="Reminder Lead Time (Hours)"
            type="number"
            value={config.autoReminderHours}
            onChange={(e) => setConfig({ ...config, autoReminderHours: Number(e.target.value) })}
          />
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mb: 2 }}>
          <FormControlLabel
            control={<Switch checked={config.conflictLock} onChange={(e) => setConfig({ ...config, conflictLock: e.target.checked })} />}
            label="Enforce atomic conflict & buffer lock on simultaneous interview assignments"
          />
          <FormControlLabel
            control={<Switch checked={config.requireRecordingConsent} onChange={(e) => setConfig({ ...config, requireRecordingConsent: e.target.checked })} />}
            label="Require participant consent confirmation before recording or transcribing interviews"
          />
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button type="submit" variant="contained" startIcon={<SaveOutlinedIcon />} disabled={weightSum !== 100}>
            Save Scheduling & Matching Rules
          </Button>
        </Box>
      </Paper>

      {/* Official API Credentials & Integration Readiness */}
      {integrations && (
        <Paper sx={{ p: { xs: 2.25, sm: 3 }, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Official Meeting & Speech-to-Text Integration Readiness
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
            Fake meeting URLs are never generated. When OAuth credentials are absent, admins can supply a manual meeting link fallback per interview.
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mb: 2 }}>
            {integrations.meetingPlatforms.map((mp) => (
              <Box key={mp.platform} sx={{ p: 1.75, borderRadius: '8px', border: '1px solid var(--color-border-subtle)', backgroundColor: 'var(--color-bg-subtle)' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{mp.platform}</Typography>
                  <Chip size="small" color={mp.configured ? 'success' : 'warning'} label={mp.configured ? 'Connected' : 'Credentials Needed'} />
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                  Scopes: {mp.requiredScopes.join(', ')}
                </Typography>
                {!mp.configured && (
                  <Typography variant="caption" color="error" sx={{ display: 'block' }}>
                    Missing env: {mp.missingEnvVars.join(', ')}
                  </Typography>
                )}
              </Box>
            ))}
          </Box>
          <Alert severity="info" sx={{ borderRadius: '8px' }}>
            STT Providers:{' '}
            {integrations.sttProviders.map((s) => `${s.label} (${s.configured ? 'Configured' : `needs ${s.missingEnvVars.join(', ')}`})`).join(' · ')}
          </Alert>
        </Paper>
      )}
    </Box>
  );
};
