import { DatabaseSync } from 'node:sqlite';
import { getDb } from '../db/connection.ts';
import { generateId } from '../utils/crypto.ts';

export type MeetingPlatform = 'Zoom' | 'Microsoft Teams' | 'Google Meet';

export interface MeetingCreationResult {
  platform: MeetingPlatform;
  providerStatus: 'Connected' | 'Not Configured' | 'Manual Fallback' | 'Error';
  externalMeetingId: string | null;
  joinUrl: string | null;
  hostUrl: string | null;
  passcode: string | null;
  isManualFallback: boolean;
  errorMessage: string | null;
}

export interface PlatformIntegrationStatus {
  platform: MeetingPlatform;
  configured: boolean;
  requiredEnvVars: string[];
  missingEnvVars: string[];
  requiredScopes: string[];
  oauthFlow: string;
}

export function getMeetingIntegrationStatuses(): PlatformIntegrationStatus[] {
  const zoomVars = ['ZOOM_ACCOUNT_ID', 'ZOOM_CLIENT_ID', 'ZOOM_CLIENT_SECRET'];
  const teamsVars = ['MS_TENANT_ID', 'MS_CLIENT_ID', 'MS_CLIENT_SECRET', 'MS_ORGANIZER_USER_ID'];
  const googleVars = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'];

  const missing = (vars: string[]) => vars.filter((v) => !process.env[v]?.trim());

  const zoomMissing = missing(zoomVars);
  const teamsMissing = missing(teamsVars);
  const googleMissing = missing(googleVars);

  return [
    {
      platform: 'Zoom',
      configured: zoomMissing.length === 0,
      requiredEnvVars: zoomVars,
      missingEnvVars: zoomMissing,
      requiredScopes: ['meeting:write:admin', 'meeting:write'],
      oauthFlow: 'Zoom Server-to-Server OAuth (https://zoom.us/oauth/token -> POST /v2/users/me/meetings)',
    },
    {
      platform: 'Microsoft Teams',
      configured: teamsMissing.length === 0,
      requiredEnvVars: teamsVars,
      missingEnvVars: teamsMissing,
      requiredScopes: ['OnlineMeetings.ReadWrite.All'],
      oauthFlow: 'Microsoft Identity Client Credentials (Graph v1.0 POST /users/{id}/onlineMeetings)',
    },
    {
      platform: 'Google Meet',
      configured: googleMissing.length === 0,
      requiredEnvVars: googleVars,
      missingEnvVars: googleMissing,
      requiredScopes: ['https://www.googleapis.com/auth/calendar.events'],
      oauthFlow: 'Google OAuth2 Refresh Token (Calendar v3 events.insert?conferenceDataVersion=1)',
    },
  ];
}

async function createZoomMeeting(params: {
  topic: string;
  startIso: string;
  durationMins: number;
  timezone: string;
}): Promise<MeetingCreationResult> {
  const accountId = process.env.ZOOM_ACCOUNT_ID?.trim();
  const clientId = process.env.ZOOM_CLIENT_ID?.trim();
  const clientSecret = process.env.ZOOM_CLIENT_SECRET?.trim();

  if (!accountId || !clientId || !clientSecret) {
    const missing = ['ZOOM_ACCOUNT_ID', 'ZOOM_CLIENT_ID', 'ZOOM_CLIENT_SECRET'].filter((k) => !process.env[k]?.trim());
    return {
      platform: 'Zoom',
      providerStatus: 'Not Configured',
      externalMeetingId: null,
      joinUrl: null,
      hostUrl: null,
      passcode: null,
      isManualFallback: false,
      errorMessage: `Zoom Meeting API credentials missing (${missing.join(', ')}). Configure OAuth credentials or provide a manual fallback meeting URL.`,
    };
  }

  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenRes = await fetch(
      `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`,
      {
        method: 'POST',
        headers: { Authorization: `Basic ${basic}` },
      }
    );
    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      throw new Error(`Zoom OAuth failed (${tokenRes.status}): ${text.slice(0, 200)}`);
    }
    const tokenData = (await tokenRes.json()) as { access_token: string };

    const meetingRes = await fetch('https://api.zoom.us/v2/users/me/meetings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        topic: params.topic,
        type: 2,
        start_time: params.startIso,
        duration: params.durationMins,
        timezone: params.timezone,
        settings: {
          waiting_room: true,
          join_before_host: false,
          auto_recording: 'cloud',
        },
      }),
    });
    if (!meetingRes.ok) {
      const text = await meetingRes.text();
      throw new Error(`Zoom create meeting failed (${meetingRes.status}): ${text.slice(0, 200)}`);
    }
    const created = (await meetingRes.json()) as {
      id: number | string;
      join_url: string;
      start_url?: string;
      password?: string;
    };

    return {
      platform: 'Zoom',
      providerStatus: 'Connected',
      externalMeetingId: String(created.id),
      joinUrl: created.join_url,
      hostUrl: created.start_url || null,
      passcode: created.password || null,
      isManualFallback: false,
      errorMessage: null,
    };
  } catch (err) {
    return {
      platform: 'Zoom',
      providerStatus: 'Error',
      externalMeetingId: null,
      joinUrl: null,
      hostUrl: null,
      passcode: null,
      isManualFallback: false,
      errorMessage: err instanceof Error ? err.message : 'Zoom Meeting API invocation failed',
    };
  }
}

async function createTeamsMeeting(params: {
  topic: string;
  startIso: string;
  endIso: string;
}): Promise<MeetingCreationResult> {
  const tenantId = process.env.MS_TENANT_ID?.trim();
  const clientId = process.env.MS_CLIENT_ID?.trim();
  const clientSecret = process.env.MS_CLIENT_SECRET?.trim();
  const organizerId = process.env.MS_ORGANIZER_USER_ID?.trim();

  if (!tenantId || !clientId || !clientSecret || !organizerId) {
    const missing = ['MS_TENANT_ID', 'MS_CLIENT_ID', 'MS_CLIENT_SECRET', 'MS_ORGANIZER_USER_ID'].filter(
      (k) => !process.env[k]?.trim()
    );
    return {
      platform: 'Microsoft Teams',
      providerStatus: 'Not Configured',
      externalMeetingId: null,
      joinUrl: null,
      hostUrl: null,
      passcode: null,
      isManualFallback: false,
      errorMessage: `Microsoft Graph Teams credentials missing (${missing.join(', ')}). Configure Azure AD App OAuth or provide a manual fallback meeting URL.`,
    };
  }

  try {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    });
    const tokenRes = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      throw new Error(`Microsoft Graph OAuth failed (${tokenRes.status}): ${text.slice(0, 200)}`);
    }
    const tokenData = (await tokenRes.json()) as { access_token: string };

    const graphRes = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(organizerId)}/onlineMeetings`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          startDateTime: params.startIso,
          endDateTime: params.endIso,
          subject: params.topic,
        }),
      }
    );
    if (!graphRes.ok) {
      const text = await graphRes.text();
      throw new Error(`Microsoft Graph onlineMeetings failed (${graphRes.status}): ${text.slice(0, 200)}`);
    }
    const created = (await graphRes.json()) as {
      id: string;
      joinWebUrl: string;
    };

    return {
      platform: 'Microsoft Teams',
      providerStatus: 'Connected',
      externalMeetingId: created.id,
      joinUrl: created.joinWebUrl,
      hostUrl: created.joinWebUrl,
      passcode: null,
      isManualFallback: false,
      errorMessage: null,
    };
  } catch (err) {
    return {
      platform: 'Microsoft Teams',
      providerStatus: 'Error',
      externalMeetingId: null,
      joinUrl: null,
      hostUrl: null,
      passcode: null,
      isManualFallback: false,
      errorMessage: err instanceof Error ? err.message : 'Microsoft Graph API invocation failed',
    };
  }
}

async function createGoogleMeetConference(params: {
  topic: string;
  startIso: string;
  endIso: string;
  timezone: string;
  attendees: string[];
}): Promise<MeetingCreationResult> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim() || 'primary';

  if (!clientId || !clientSecret || !refreshToken) {
    const missing = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'].filter(
      (k) => !process.env[k]?.trim()
    );
    return {
      platform: 'Google Meet',
      providerStatus: 'Not Configured',
      externalMeetingId: null,
      joinUrl: null,
      hostUrl: null,
      passcode: null,
      isManualFallback: false,
      errorMessage: `Google Calendar / Meet OAuth credentials missing (${missing.join(', ')}). Configure OAuth2 credentials or provide a manual fallback meeting URL.`,
    };
  }

  try {
    const tokenBody = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenBody.toString(),
    });
    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      throw new Error(`Google OAuth refresh failed (${tokenRes.status}): ${text.slice(0, 200)}`);
    }
    const tokenData = (await tokenRes.json()) as { access_token: string };

    const eventRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?conferenceDataVersion=1`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary: params.topic,
          start: { dateTime: params.startIso, timeZone: params.timezone },
          end: { dateTime: params.endIso, timeZone: params.timezone },
          attendees: params.attendees.filter(Boolean).map((email) => ({ email })),
          conferenceData: {
            createRequest: {
              requestId: generateId('GMEET'),
              conferenceSolutionKey: { type: 'hangoutsMeet' },
            },
          },
        }),
      }
    );
    if (!eventRes.ok) {
      const text = await eventRes.text();
      throw new Error(`Google Calendar event creation failed (${eventRes.status}): ${text.slice(0, 200)}`);
    }
    const created = (await eventRes.json()) as {
      id: string;
      hangoutLink?: string;
      conferenceData?: { conferenceId?: string };
    };

    return {
      platform: 'Google Meet',
      providerStatus: created.hangoutLink ? 'Connected' : 'Error',
      externalMeetingId: created.conferenceData?.conferenceId || created.id,
      joinUrl: created.hangoutLink || null,
      hostUrl: created.hangoutLink || null,
      passcode: null,
      isManualFallback: false,
      errorMessage: created.hangoutLink ? null : 'Google Calendar event created without hangoutLink.',
    };
  } catch (err) {
    return {
      platform: 'Google Meet',
      providerStatus: 'Error',
      externalMeetingId: null,
      joinUrl: null,
      hostUrl: null,
      passcode: null,
      isManualFallback: false,
      errorMessage: err instanceof Error ? err.message : 'Google Calendar API invocation failed',
    };
  }
}

export function isValidHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function provisionMeetingForInterview(params: {
  interviewId: string;
  platform: MeetingPlatform;
  topic: string;
  startIso: string;
  endIso: string;
  durationMins: number;
  timezone: string;
  attendees: string[];
  manualMeetingLink?: string;
}): Promise<MeetingCreationResult> {
  if (params.manualMeetingLink && params.manualMeetingLink.trim()) {
    const cleanUrl = params.manualMeetingLink.trim();
    if (!isValidHttpsUrl(cleanUrl)) {
      return {
        platform: params.platform,
        providerStatus: 'Error',
        externalMeetingId: null,
        joinUrl: null,
        hostUrl: null,
        passcode: null,
        isManualFallback: true,
        errorMessage: 'Provided manual meeting link is not a valid URL.',
      };
    }
    return {
      platform: params.platform,
      providerStatus: 'Manual Fallback',
      externalMeetingId: null,
      joinUrl: cleanUrl,
      hostUrl: cleanUrl,
      passcode: null,
      isManualFallback: true,
      errorMessage: null,
    };
  }

  switch (params.platform) {
    case 'Zoom':
      return createZoomMeeting(params);
    case 'Microsoft Teams':
      return createTeamsMeeting(params);
    case 'Google Meet':
      return createGoogleMeetConference(params);
  }
}

export function upsertMeetingIntegrationRecord(
  params: {
    interviewId: string;
    result: MeetingCreationResult;
    createdBy: string;
  },
  dbOverride?: DatabaseSync
): void {
  const db = dbOverride || getDb();
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM meeting_integrations WHERE interview_id = ?')
    .get(params.interviewId) as { id: string } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE meeting_integrations
      SET platform = ?, provider_status = ?, external_meeting_id = ?, join_url = ?, host_url = ?,
          passcode = ?, is_manual_fallback = ?, error_message = ?, updated_at = ?
      WHERE interview_id = ?
    `).run(
      params.result.platform,
      params.result.providerStatus,
      params.result.externalMeetingId,
      params.result.joinUrl,
      params.result.hostUrl,
      params.result.passcode,
      params.result.isManualFallback ? 1 : 0,
      params.result.errorMessage,
      now,
      params.interviewId
    );
  } else {
    db.prepare(`
      INSERT INTO meeting_integrations (
        id, interview_id, platform, provider_status, external_meeting_id, join_url, host_url,
        passcode, is_manual_fallback, error_message, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      generateId('MTG'),
      params.interviewId,
      params.result.platform,
      params.result.providerStatus,
      params.result.externalMeetingId,
      params.result.joinUrl,
      params.result.hostUrl,
      params.result.passcode,
      params.result.isManualFallback ? 1 : 0,
      params.result.errorMessage,
      params.createdBy,
      now,
      now
    );
  }
}
