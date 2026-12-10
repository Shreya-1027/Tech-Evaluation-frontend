import React, { useState } from 'react';
import {
  Box,
  Button,
  Divider,
  FormControlLabel,
  MenuItem,
  Paper,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useAppState } from '../../../context/AppStateContext';
import { useToast } from '../../../context/ToastContext';

export const WorkflowSecurityTab: React.FC = () => {
  const { workflowConfig, updateWorkflowConfig } = useAppState();
  const { showToast } = useToast();

  const [emailNotifications, setEmailNotifications] = useState(workflowConfig.emailNotifications);
  const [conflictLock, setConflictLock] = useState(workflowConfig.conflictLock);
  const [mfaEnforced, setMfaEnforced] = useState(workflowConfig.mfaEnforced);
  const [lockFeedbackOnApproval, setLockFeedbackOnApproval] = useState(workflowConfig.lockFeedbackOnApproval);
  const [autoReminderHours, setAutoReminderHours] = useState(workflowConfig.autoReminderHours);
  const [reportRetryLimit, setReportRetryLimit] = useState(workflowConfig.reportRetryLimit);
  const [sessionTimeoutMins, setSessionTimeoutMins] = useState(workflowConfig.sessionTimeoutMins);
  const [externalBridgePlatform, setExternalBridgePlatform] = useState(workflowConfig.externalBridgePlatform);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateWorkflowConfig({
      emailNotifications,
      conflictLock,
      mfaEnforced,
      lockFeedbackOnApproval,
      autoReminderHours,
      reportRetryLimit,
      sessionTimeoutMins,
      externalBridgePlatform,
    });
    showToast('Workflow automation & security policies saved', 'success');
  };

  return (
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
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.35 }}>
        Workflow Automation, Notifications & Security Policies
      </Typography>
      <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2.5 }}>
        Configure scheduling conflict enforcement, feedback immutability, reminder cadence, report queue retries, and session security.
      </Typography>

      <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-muted)', display: 'block', mb: 1.25 }}>
        Scheduling & External Bridge Safeguards
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 2 }}>
        <TextField
          select
          label="Default External Meeting Bridge"
          value={externalBridgePlatform}
          onChange={(e) => setExternalBridgePlatform(e.target.value)}
        >
          <MenuItem value="External Video Bridge (Zoom / Teams)">External Video Bridge (Zoom / Teams)</MenuItem>
          <MenuItem value="Zoom Enterprise Bridge">Zoom Enterprise Bridge</MenuItem>
          <MenuItem value="Microsoft Teams Interview Link">Microsoft Teams Interview Link</MenuItem>
          <MenuItem value="Google Meet Corporate Workspace">Google Meet Corporate Workspace</MenuItem>
        </TextField>
        <TextField
          label="Pre-Evaluation Reminder Lead Time (Hours)"
          type="number"
          slotProps={{ htmlInput: { min: 1, max: 48 } }}
          value={autoReminderHours}
          onChange={(e) => setAutoReminderHours(Number(e.target.value))}
        />
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, mb: 2.5 }}>
        <FormControlLabel
          control={<Switch checked={conflictLock} onChange={(e) => setConflictLock(e.target.checked)} />}
          label="Enforce strict overlap prevention on evaluator slot bookings"
        />
        <FormControlLabel
          control={<Switch checked={lockFeedbackOnApproval} onChange={(e) => setLockFeedbackOnApproval(e.target.checked)} />}
          label="Lock feedback scorecards automatically upon Evaluator Admin approval"
        />
        <FormControlLabel
          control={<Switch checked={emailNotifications} onChange={(e) => setEmailNotifications(e.target.checked)} />}
          label="Dispatch simulated SMTP email notifications on workflow transitions"
        />
      </Box>

      <Divider sx={{ my: 2.5 }} />

      <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-muted)', display: 'block', mb: 1.25 }}>
        Session Security & Report Worker Limits
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 2 }}>
        <TextField
          label="Idle Session Timeout (Minutes)"
          type="number"
          slotProps={{ htmlInput: { min: 15, max: 240 } }}
          value={sessionTimeoutMins}
          onChange={(e) => setSessionTimeoutMins(Number(e.target.value))}
        />
        <TextField
          label="Failed Report Auto-Retry Limit"
          type="number"
          slotProps={{ htmlInput: { min: 1, max: 5 } }}
          value={reportRetryLimit}
          onChange={(e) => setReportRetryLimit(Number(e.target.value))}
        />
      </Box>

      <FormControlLabel
        control={<Switch checked={mfaEnforced} onChange={(e) => setMfaEnforced(e.target.checked)} />}
        label="Enforce multi-factor verification policy for administrative & auditor sign-ins"
      />

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 3 }}>
        <Button type="submit" variant="contained" startIcon={<SaveOutlinedIcon fontSize="small" />} sx={{ whiteSpace: 'nowrap' }}>
          Save Workflow & Security
        </Button>
      </Box>
    </Paper>
  );
};
