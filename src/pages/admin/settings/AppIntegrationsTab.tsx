import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField,
  Paper,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import LinkIcon from '@mui/icons-material/Link';
import { useAuth } from '../../../context/AuthContext';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import { adminApi } from '../../../services/apiClient';
import { useToast } from '../../../context/ToastContext';

type IntegrationStatus = Awaited<ReturnType<typeof adminApi.getIntegrationsStatus>>;

type App = IntegrationStatus['meetingPlatforms'][number];
type DialogState = { mode: 'add' } | { mode: 'connect' | 'disconnect'; app: App };
export const AppIntegrationsTab: React.FC = () => {
  const { currentUser, hasPermission } = useAuth();
  const canManage = currentUser?.roleCode === 'MAIN_ADMIN' && hasPermission('Settings & Masters', 'edit');
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [template, setTemplate] = useState('');
  const open = (state: DialogState) => {
    setFormError('');
    setTemplate('');
    setDialog(state);
  };
  const { showToast } = useToast();
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadIntegrations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const status = await adminApi.getIntegrationsStatus();
      if (!status || !Array.isArray(status.meetingPlatforms)) {
        throw new Error('Integration status response is invalid.');
      }
      setIntegrations(status);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load integration status.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadIntegrations();
  }, [loadIntegrations]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || saving || !canManage) return;
    const fields = new FormData(event.currentTarget);
    setFormError('');
    setSaving(true);
    try {
      if (dialog.mode === 'add') {
        await adminApi.addMeetingApp(String(fields.get('name')).trim(), template.trim());
        showToast('Meeting app added to scheduling', 'success');
      } else {
        const connecting = dialog.mode === 'connect';
        await adminApi.connectMeetingApp(dialog.app.platform, connecting);
        showToast(dialog.app.platform + (connecting ? ' enabled locally' : ' disabled'), 'success');
      }
      setDialog(null);
      await loadIntegrations();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save the connection.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Paper
      sx={{
        p: { xs: 2.25, sm: 3 },
        border: '1px solid var(--color-border)',
        borderRadius: '10px',
        background: 'var(--color-bg-card-gloss)',
      }}
    >
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2.5 }}>
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.4 }}>
            Meeting App Integrations
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Choose meeting apps for demo scheduling. Changes stay in this browser.
          </Typography>
        </Box>
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
        <Button
          variant="outlined"
          startIcon={loading ? <CircularProgress size={16} /> : <RefreshOutlinedIcon />}
          onClick={() => void loadIntegrations()}
          disabled={loading}
        >
          Refresh Status
        </Button>
        {canManage && <Button variant="contained" startIcon={<AddIcon />} disabled={loading}
          onClick={() => open({ mode: 'add' })}>Add App</Button>}
        </Stack>
      </Box>

      {error && !integrations && (
        <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
      )}

      {loading && !integrations ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
          <CircularProgress />
        </Box>
      ) : integrations ? (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: 1.5 }}>
            {integrations.meetingPlatforms.map((platform) => (
              <Paper
                key={platform.platform}
                variant="outlined"
                sx={{
                  p: 2, display: 'flex', flexDirection: 'column', minWidth: 0, overflowWrap: 'anywhere',
                  borderRadius: '10px',
                  borderColor: 'var(--color-border)',
                  backgroundColor: 'var(--color-bg-subtle)',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1.5, mb: 1.5 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                    <Box sx={{
                      width: 40,
                      height: 40,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '9px',
                      color: 'var(--color-primary)',
                      backgroundColor: 'var(--color-primary-soft-bg)',
                      flexShrink: 0,
                    }}>
                      <VideocamOutlinedIcon />
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {platform.platform}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {platform.custom ? 'Room link' : 'Video conferencing'}
                      </Typography>
                    </Box>
                  </Box>
                  <Chip
                    size="small"
                    color={platform.configured ? 'success' : 'warning'}
                    icon={platform.configured ? <CheckCircleOutlineIcon /> : undefined}
                    label={platform.disabled ? 'Disabled' : platform.custom ? 'Enabled' :
                      platform.configured ? 'Enabled locally' : 'Setup required'}
                  />
                </Box>

                <Divider sx={{ mb: 1.5 }} />
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{platform.custom ? 'Room links' : 'Local preview'}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ mb: 2, mt: 0.5 }}>
                  {platform.custom ? 'Creates a unique room link for each scheduled meeting.'
                    : 'Video conferencing'}
                </Typography>
                <Box sx={{ mt: 'auto' }}>
                  <Typography variant="body2" color="text.secondary">
                    {platform.disabled ? 'Automatic link creation is off.'
                      : platform.custom ? 'Link format validated. No account authorization required.'
                      : 'Demo only. No provider account is connected.'}
                  </Typography>
                  {canManage && <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 2 }}>
                    {!platform.configured && <Button startIcon={<LinkIcon />} disabled={loading}
                      variant="contained" onClick={() => open({ mode: 'connect', app: platform })}>
                      Enable
                    </Button>}
                    {platform.configured && <Button color="error" disabled={loading}
                      onClick={() => open({ mode: 'disconnect', app: platform })}>Disable</Button>}
                  </Stack>}
                </Box>
              </Paper>
            ))}
          </Box>
        </>
      ) : null}
      <Dialog open={Boolean(dialog)} onClose={() => !saving && setDialog(null)} fullWidth maxWidth="sm">
        {dialog && <Box component="form" autoComplete="off" onSubmit={submit}>
          <DialogTitle>{dialog.mode === 'add' ? 'Add meeting app' :
            (dialog.mode === 'connect' ? 'Enable ' : 'Disable ') + dialog.app.platform}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {dialog.mode === 'add' ? <>
                <Typography variant="body2">Use a provider that opens a new meeting when someone visits a unique room URL.</Typography>
                <TextField required name="name" label="App name" placeholder="Team video" slotProps={{ htmlInput: { maxLength: 60 } }} />
                <TextField required label="HTTPS room link template" value={template} onChange={e => setTemplate(e.target.value)}
                  placeholder="https://meet.example.com/{room}"
                  helperText="Include {room} in the path. Do not include passwords, tokens or query parameters." />
                {template.includes('{room}') && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                  Example link: {template.replace('{room}', 'sample-room')}
                </Typography>}
                <Alert severity="info">This checks the URL format only. Use a trusted provider that supports room links.</Alert>
              </> : dialog.mode === 'disconnect' ?
                <Typography>Disable {dialog.app.platform} in this browser?</Typography>
                : <Alert severity="info">Enable {dialog.app.platform} for demo scheduling? This saves your choice locally without contacting a provider.</Alert>}
              {formError && <Alert severity="error">{formError}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button disabled={saving} onClick={() => setDialog(null)}>Cancel</Button>
            <Button disabled={saving} variant="contained" type="submit" color={dialog.mode === 'disconnect' ? 'error' : 'primary'}>
              {saving ? 'Please wait...' : dialog.mode === 'add' ? 'Add App' : dialog.mode === 'disconnect' ? 'Disable' : 'Enable'}
            </Button>
          </DialogActions>
        </Box>}
      </Dialog>
    </Paper>
  );
};
