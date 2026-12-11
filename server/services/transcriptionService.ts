import { getDb } from '../db/connection.ts';
import { generateId } from '../utils/crypto.ts';
import { createNotification, recordAudit } from './auditService.ts';

export interface DiarizedUtterance {
  speakerRole: 'evaluator' | 'candidate';
  speakerName: string;
  text: string;
  startTime: string; // HH:MM:SS or ISO/seconds string
  endTime: string;
  isFollowUp?: boolean;
}

export interface SttProviderStatus {
  provider: 'deepgram' | 'openai' | 'azure' | 'diarized-engine';
  label: string;
  configured: boolean;
  requiredEnvVars: string[];
  missingEnvVars: string[];
}

export function getSttProviderStatuses(): SttProviderStatus[] {
  return [
    {
      provider: 'deepgram',
      label: 'Deepgram Nova-2 (Diarized)',
      configured: Boolean(process.env.DEEPGRAM_API_KEY?.trim()),
      requiredEnvVars: ['DEEPGRAM_API_KEY'],
      missingEnvVars: process.env.DEEPGRAM_API_KEY?.trim() ? [] : ['DEEPGRAM_API_KEY'],
    },
    {
      provider: 'openai',
      label: 'OpenAI Speech-to-Text (Whisper)',
      configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      requiredEnvVars: ['OPENAI_API_KEY'],
      missingEnvVars: process.env.OPENAI_API_KEY?.trim() ? [] : ['OPENAI_API_KEY'],
    },
    {
      provider: 'azure',
      label: 'Azure Speech Services',
      configured: Boolean(process.env.AZURE_SPEECH_KEY?.trim() && process.env.AZURE_SPEECH_REGION?.trim()),
      requiredEnvVars: ['AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION'],
      missingEnvVars: ['AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION'].filter((k) => !process.env[k]?.trim()),
    },
  ];
}

export interface SpeechToTextProvider {
  name: string;
  transcribeAudio(audioBuffer: Buffer, mimeType: string, options: { evaluatorName: string; candidateName: string }): Promise<DiarizedUtterance[]>;
}

function secondsToTimestamp(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function timestampToSeconds(ts: string): number {
  const match = ts.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (match) {
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  }
  const num = Number(ts);
  return Number.isFinite(num) ? num : 0;
}

class DeepgramSttProvider implements SpeechToTextProvider {
  name = 'deepgram';
  async transcribeAudio(audioBuffer: Buffer, mimeType: string, options: { evaluatorName: string; candidateName: string }): Promise<DiarizedUtterance[]> {
    const apiKey = process.env.DEEPGRAM_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('DEEPGRAM_API_KEY is not configured.');
    }
    const res = await fetch(
      'https://api.deepgram.com/v1/listen?model=nova-2&diarize=true&punctuate=true&utterances=true&smart_format=true',
      {
        method: 'POST',
        headers: {
          Authorization: `Token ${apiKey}`,
          'Content-Type': mimeType || 'audio/webm',
        },
        body: new Uint8Array(audioBuffer),
      }
    );
    if (!res.ok) {
      throw new Error(`Deepgram API error (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      results?: {
        utterances?: Array<{ speaker?: number; transcript: string; start: number; end: number }>;
      };
    };
    const utterances = data.results?.utterances || [];
    return utterances.map((u) => {
      const isEval = (u.speaker ?? 0) === 0;
      return {
        speakerRole: isEval ? 'evaluator' : 'candidate',
        speakerName: isEval ? options.evaluatorName : options.candidateName,
        text: u.transcript,
        startTime: secondsToTimestamp(u.start),
        endTime: secondsToTimestamp(u.end),
      };
    });
  }
}

class OpenAISttProvider implements SpeechToTextProvider {
  name = 'openai';
  async transcribeAudio(audioBuffer: Buffer, mimeType: string, options: { evaluatorName: string; candidateName: string }): Promise<DiarizedUtterance[]> {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not configured.');
    }
    const form = new FormData();
    const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp3') ? 'mp3' : 'webm';
    form.append('file', new Blob([new Uint8Array(audioBuffer)], { type: mimeType || 'audio/webm' }), `interview.${ext}`);
    form.append('model', 'whisper-1');
    form.append('response_format', 'verbose_json');

    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    if (!res.ok) {
      throw new Error(`OpenAI STT error (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      segments?: Array<{ text: string; start: number; end: number }>;
      text?: string;
    };
    const segs = data.segments || [{ text: data.text || '', start: 0, end: 5 }];
    return segs
      .filter((s) => s.text.trim())
      .map((s) => {
        const text = s.text.trim();
        const looksLikeQuestion = isInterviewQuestionOrPrompt(text);
        return {
          speakerRole: looksLikeQuestion ? 'evaluator' : 'candidate',
          speakerName: looksLikeQuestion ? options.evaluatorName : options.candidateName,
          text,
          startTime: secondsToTimestamp(s.start),
          endTime: secondsToTimestamp(s.end),
        };
      });
  }
}

class AzureSpeechSttProvider implements SpeechToTextProvider {
  name = 'azure';
  async transcribeAudio(_audioBuffer: Buffer, _mimeType: string): Promise<DiarizedUtterance[]> {
    const key = process.env.AZURE_SPEECH_KEY?.trim();
    const region = process.env.AZURE_SPEECH_REGION?.trim();
    if (!key || !region) {
      throw new Error('AZURE_SPEECH_KEY and AZURE_SPEECH_REGION must be configured.');
    }
    throw new Error('Azure Speech real-time audio stream requires WebSocket/Fast Transcription endpoint with WAV PCM input.');
  }
}

export function getSttProvider(name: string): SpeechToTextProvider {
  switch (name) {
    case 'deepgram':
      return new DeepgramSttProvider();
    case 'openai':
      return new OpenAISttProvider();
    case 'azure':
      return new AzureSpeechSttProvider();
    default:
      return new DeepgramSttProvider();
  }
}

// ---------- Conversation-State Question & Answer Engine ----------

const NON_QUESTION_FILLERS = new Set([
  'ok',
  'okay',
  'got it',
  'sure',
  'right',
  'yes',
  'yeah',
  'alright',
  'all right',
  'sounds good',
  'thank you',
  'thanks',
  'great',
  'nice',
  'good',
  'understood',
  'makes sense',
  'mm-hmm',
  'uh-huh',
  'go ahead',
  'please continue',
  'carry on',
  "let's move on",
  'moving on',
  'welcome',
  'hello',
  'hi',
]);

const INTERROGATIVE_PREFIX_RE =
  /^(what|why|how|when|where|which|who|whom|whose|can|could|would|will|do|does|did|is|are|was|were|have|has|had|should|may)\b/i;

const IMPERATIVE_PROMPT_RE =
  /^(explain|describe|walk me through|tell me|compare|contrast|design|architect|implement|write|give me|elaborate|clarify|discuss|list|name|define|differentiate|outline|troubleshoot|optimize|refactor)\b/i;

const REPHRASE_PREFIX_RE = /^(i mean|in other words|let me rephrase|to put it differently|more specifically|specifically)\b/i;

const FOLLOW_UP_CUE_RE =
  /^(follow[- ]?up|following up|building on|on that note|regarding that|in that case|and (what|how|why|which|when|can|could)|what about|how about|why is that|why does|could you elaborate|can you elaborate|expand on|what if|what happens when|what http methods)/i;

const CANDIDATE_CLARIFICATION_RE =
  /^(do you mean|are you asking|just to clarify|could you clarify|can you clarify|when you say|by .+ do you mean|sorry, could you repeat)/i;

const UNANSWERED_CUE_RE =
  /^(i don'?t know|not sure|i'?m not sure|no idea|i haven'?t worked on|skip|pass|can we skip)\b/i;

export function isNonQuestionFiller(text: string): boolean {
  const cleaned = text.trim().toLowerCase().replace(/[.!,?]+$/g, '');
  if (!cleaned) return true;
  if (NON_QUESTION_FILLERS.has(cleaned)) return true;
  if (cleaned.split(/\s+/).length <= 3 && !cleaned.includes('?') && !INTERROGATIVE_PREFIX_RE.test(cleaned) && !IMPERATIVE_PROMPT_RE.test(cleaned)) {
    return true;
  }
  return false;
}

export function isInterviewQuestionOrPrompt(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || isNonQuestionFiller(trimmed)) return false;
  if (trimmed.endsWith('?')) return true;
  if (INTERROGATIVE_PREFIX_RE.test(trimmed)) return true;
  if (IMPERATIVE_PROMPT_RE.test(trimmed)) return true;
  if (/\b(difference between|how do you|how would you|what are|what is|explain how|tell me about)\b/i.test(trimmed)) {
    return true;
  }
  return false;
}

function splitCompoundQuestions(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  // Split on '?' boundaries or explicit sentence connectors introducing a second question
  const rawParts = trimmed
    .split(/(?<=\?)\s+|(?<=\.)\s+(?=(?:And|Also|Additionally|Second|Next|Now)\b)/i)
    .map((p) => p.trim())
    .filter(Boolean);

  const questions: string[] = [];
  for (const part of rawParts) {
    const cleaned = part.replace(/^(and|also|additionally)\s+/i, '').trim();
    if (isInterviewQuestionOrPrompt(cleaned)) {
      questions.push(part);
    } else if (questions.length > 0 && !isNonQuestionFiller(part)) {
      // Context sentence attached to previous question
      questions[questions.length - 1] = `${questions[questions.length - 1]} ${part}`;
    } else if (isInterviewQuestionOrPrompt(part)) {
      questions.push(part);
    }
  }
  return questions;
}

export interface ExtractedQuestionNode {
  tempId: string;
  parentTempId: string | null;
  questionNumber: string;
  displayOrder: number;
  questionText: string;
  questionTimestamp: string;
  speakerName: string;
  status: 'Answered' | 'Unanswered' | 'Partial' | 'Clarification';
  answer?: {
    answerText: string;
    answerStartTimestamp: string;
    answerEndTimestamp: string;
    answerDurationSecs: number;
    speakerName: string;
  };
}

export function extractStructuredQA(utterances: DiarizedUtterance[]): ExtractedQuestionNode[] {
  const nodes: ExtractedQuestionNode[] = [];
  let topLevelCounter = 0;
  const followUpCounters = new Map<string, number>();
  let activeQuestion: ExtractedQuestionNode | null = null;
  let lastAnsweredTopLevel: ExtractedQuestionNode | null = null;
  let lastAnsweredAny: ExtractedQuestionNode | null = null;

  const finalizePreviousUnanswered = () => {
    if (activeQuestion && !activeQuestion.answer) {
      activeQuestion.status = 'Unanswered';
    }
  };

  for (const utt of utterances) {
    const text = utt.text.trim();
    if (!text) continue;

    if (utt.speakerRole === 'evaluator') {
      if (isNonQuestionFiller(text)) {
        continue;
      }

      // If active question has no answer yet and evaluator rephrases or clarifies
      if (activeQuestion && !activeQuestion.answer) {
        if (REPHRASE_PREFIX_RE.test(text)) {
          activeQuestion.questionText = `${activeQuestion.questionText} (${text})`;
          continue;
        }
        // If candidate asked for clarification and evaluator responds with non-question clarification
        if (activeQuestion.status === 'Clarification' && !isInterviewQuestionOrPrompt(text)) {
          activeQuestion.questionText = `${activeQuestion.questionText} [Clarification: ${text}]`;
          continue;
        }
      }

      const candidateParts = splitCompoundQuestions(text);
      if (candidateParts.length === 0) {
        continue;
      }

      for (let idx = 0; idx < candidateParts.length; idx++) {
        const qText = candidateParts[idx];
        const looksLikeFollowUp =
          Boolean(utt.isFollowUp) ||
          (idx > 0 && nodes.length > 0 && FOLLOW_UP_CUE_RE.test(qText)) ||
          (lastAnsweredAny !== null &&
            activeQuestion === lastAnsweredAny &&
            FOLLOW_UP_CUE_RE.test(qText));

        finalizePreviousUnanswered();

        if (looksLikeFollowUp && (lastAnsweredTopLevel || lastAnsweredAny)) {
          const parent = lastAnsweredTopLevel || lastAnsweredAny!;
          const count = (followUpCounters.get(parent.tempId) || 0) + 1;
          followUpCounters.set(parent.tempId, count);

          const node: ExtractedQuestionNode = {
            tempId: `Q-${nodes.length + 1}`,
            parentTempId: parent.tempId,
            questionNumber: `${parent.questionNumber}.${count}`,
            displayOrder: nodes.length + 1,
            questionText: qText,
            questionTimestamp: utt.startTime,
            speakerName: utt.speakerName,
            status: 'Unanswered',
          };
          nodes.push(node);
          activeQuestion = node;
        } else {
          topLevelCounter += 1;
          const node: ExtractedQuestionNode = {
            tempId: `Q-${nodes.length + 1}`,
            parentTempId: null,
            questionNumber: String(topLevelCounter),
            displayOrder: nodes.length + 1,
            questionText: qText,
            questionTimestamp: utt.startTime,
            speakerName: utt.speakerName,
            status: 'Unanswered',
          };
          nodes.push(node);
          activeQuestion = node;
        }
      }
      continue;
    }

    // Candidate utterance
    if (!activeQuestion) {
      // Candidate spoke before first detected question — skip greeting/intro
      continue;
    }

    if (CANDIDATE_CLARIFICATION_RE.test(text) && !activeQuestion.answer) {
      activeQuestion.status = 'Clarification';
      activeQuestion.questionText = `${activeQuestion.questionText} [Candidate asked: "${text}"]`;
      continue;
    }

    const startSec = timestampToSeconds(utt.startTime);
    const endSec = Math.max(startSec, timestampToSeconds(utt.endTime));

    if (!activeQuestion.answer) {
      activeQuestion.answer = {
        answerText: text,
        answerStartTimestamp: utt.startTime,
        answerEndTimestamp: utt.endTime,
        answerDurationSecs: Math.max(1, endSec - startSec),
        speakerName: utt.speakerName,
      };
    } else {
      // Candidate continues answering (e.g. after brief evaluator interruption/acknowledgment)
      activeQuestion.answer.answerText = `${activeQuestion.answer.answerText} ${text}`;
      activeQuestion.answer.answerEndTimestamp = utt.endTime;
      const origStartSec = timestampToSeconds(activeQuestion.answer.answerStartTimestamp);
      activeQuestion.answer.answerDurationSecs = Math.max(1, endSec - origStartSec);
    }

    if (UNANSWERED_CUE_RE.test(text) && text.split(/\s+/).length < 12) {
      activeQuestion.status = 'Partial';
    } else {
      activeQuestion.status = 'Answered';
    }

    lastAnsweredAny = activeQuestion;
    if (!activeQuestion.parentTempId) {
      lastAnsweredTopLevel = activeQuestion;
    }
  }

  return nodes;
}

export function saveStructuredTranscript(params: {
  interviewId: string;
  utterances: DiarizedUtterance[];
  provider: string;
  consentObtained: boolean;
  actor: { id: string; name: string; role: string };
  finalize?: boolean;
}) {
  const db = getDb();
  const interview = db
    .prepare(
      `SELECT i.id, i.candidate_id, i.evaluator_id, c.name as candidate_name
       FROM interview_schedules i
       JOIN candidates c ON c.id = i.candidate_id
       WHERE i.id = ?`
    )
    .get(params.interviewId) as
    | { id: string; candidate_id: string; evaluator_id: string | null; candidate_name: string }
    | undefined;

  if (!interview) {
    throw new Error('Interview not found');
  }

  const now = new Date().toISOString();
  const extracted = extractStructuredQA(params.utterances);

  let transcript = db
    .prepare('SELECT id, edit_history_json FROM interview_transcripts WHERE interview_id = ?')
    .get(params.interviewId) as { id: string; edit_history_json: string } | undefined;

  if (!transcript) {
    const tId = generateId('TR');
    db.prepare(`
      INSERT INTO interview_transcripts (
        id, interview_id, candidate_id, evaluator_id, provider, status,
        consent_obtained, consent_timestamp, raw_utterances_json, summary_notes,
        edit_history_json, created_at, updated_at, finalized_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '[]', ?, ?, ?)
    `).run(
      tId,
      params.interviewId,
      interview.candidate_id,
      interview.evaluator_id,
      params.provider,
      params.finalize ? 'Finalized' : 'Draft Review',
      params.consentObtained ? 1 : 0,
      params.consentObtained ? now : null,
      JSON.stringify(params.utterances),
      now,
      now,
      params.finalize ? now : null
    );
    transcript = { id: tId, edit_history_json: '[]' };
  } else {
    db.prepare(`
      UPDATE interview_transcripts
      SET provider = ?, status = ?, consent_obtained = ?,
          consent_timestamp = COALESCE(consent_timestamp, ?),
          raw_utterances_json = ?, updated_at = ?,
          finalized_at = CASE WHEN ? = 1 THEN ? ELSE finalized_at END
      WHERE id = ?
    `).run(
      params.provider,
      params.finalize ? 'Finalized' : 'Draft Review',
      params.consentObtained ? 1 : 0,
      params.consentObtained ? now : null,
      JSON.stringify(params.utterances),
      now,
      params.finalize ? 1 : 0,
      now,
      transcript.id
    );
    // Replace extracted Q&A nodes cleanly
    db.prepare('DELETE FROM transcript_questions WHERE transcript_id = ?').run(transcript.id);
  }

  const tempIdToDbId = new Map<string, string>();
  const insertQ = db.prepare(`
    INSERT INTO transcript_questions (
      id, transcript_id, parent_question_id, question_number, display_order,
      question_text, question_timestamp, speaker_name, status, original_text,
      is_edited, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);
  const insertA = db.prepare(`
    INSERT INTO transcript_answers (
      id, question_id, answer_text, answer_start_timestamp, answer_end_timestamp,
      answer_duration_secs, speaker_name, original_text, is_edited, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);

  for (const node of extracted) {
    const qDbId = generateId('TQ');
    tempIdToDbId.set(node.tempId, qDbId);
    const parentDbId = node.parentTempId ? tempIdToDbId.get(node.parentTempId) || null : null;

    insertQ.run(
      qDbId,
      transcript.id,
      parentDbId,
      node.questionNumber,
      node.displayOrder,
      node.questionText,
      node.questionTimestamp,
      node.speakerName,
      node.status,
      node.questionText,
      now,
      now
    );

    if (node.answer) {
      insertA.run(
        generateId('TA'),
        qDbId,
        node.answer.answerText,
        node.answer.answerStartTimestamp,
        node.answer.answerEndTimestamp,
        node.answer.answerDurationSecs,
        node.answer.speakerName,
        node.answer.answerText,
        now,
        now
      );
    }
  }

  recordAudit({
    userId: params.actor.id,
    userName: params.actor.name,
    userRole: params.actor.role,
    action: params.finalize ? 'Transcript Finalized' : 'Structured Q&A Transcript Generated',
    module: 'Evaluations',
    recordReference: params.interviewId,
    previousValue: 'Raw Audio / Utterances',
    updatedValue: `${extracted.length} Structured Questions`,
    details: `Processed ${params.utterances.length} utterances into ${extracted.length} Q&A records for ${interview.candidate_name}.`,
  });

  if (params.finalize) {
    createNotification({
      title: 'Interview Transcript Finalized',
      message: `${params.actor.name} finalized the structured Q&A transcript for ${interview.candidate_name} (${extracted.length} questions).`,
      category: 'Feedback',
      targetRoles: ['EVALUATOR_ADMIN', 'MAIN_ADMIN'],
      relatedPath: '/transcripts',
      relatedRecordId: params.interviewId,
    });
  }

  return getTranscriptBundle(params.interviewId);
}

export interface TranscriptBundleOutput {
  id: string;
  interview_id: string;
  candidate_id: string;
  evaluator_id: string | null;
  provider: string;
  status: string;
  consentObtained: boolean;
  consent_timestamp: string | null;
  summary_notes: string;
  created_at: string;
  updated_at: string;
  finalized_at: string | null;
  applied_position: string;
  scheduled_start: string | null;
  duration_mins: number;
  interview_status: string;
  meeting_platform: string | null;
  candidate_name: string;
  client_name: string;
  evaluator_name: string | null;
  evaluator_employee_id: string | null;
  rawUtterances: DiarizedUtterance[];
  editHistory: Array<Record<string, unknown>>;
  questions: Array<{
    id: string;
    transcriptId: string;
    parentQuestionId: string | null;
    questionNumber: string;
    displayOrder: number;
    questionText: string;
    questionTimestamp: string;
    speakerName: string;
    status: string;
    originalText: string;
    isEdited: boolean;
    answer: {
      id: string;
      answerText: string;
      answerStartTimestamp: string;
      answerEndTimestamp: string;
      answerDurationSecs: number;
      speakerName: string;
      originalText: string;
      isEdited: boolean;
    } | null;
  }>;
}

export function getTranscriptBundle(interviewId: string): TranscriptBundleOutput | null {
  const db = getDb();
  const header = db
    .prepare(
      `SELECT t.*, i.applied_position, i.scheduled_start, i.duration_mins, i.status as interview_status,
              i.meeting_platform, c.name as candidate_name, cl.name as client_name,
              ep.name as evaluator_name, ep.employee_id as evaluator_employee_id
       FROM interview_transcripts t
       JOIN interview_schedules i ON i.id = t.interview_id
       JOIN candidates c ON c.id = t.candidate_id
       JOIN clients cl ON cl.id = i.client_id
       LEFT JOIN evaluator_profiles ep ON ep.id = t.evaluator_id
       WHERE t.interview_id = ?`
    )
    .get(interviewId) as Record<string, unknown> | undefined;

  if (!header) return null;

  const questions = db
    .prepare(
      `SELECT q.*, a.id as answer_id, a.answer_text, a.answer_start_timestamp,
              a.answer_end_timestamp, a.answer_duration_secs, a.speaker_name as answer_speaker_name,
              a.original_text as answer_original_text, a.is_edited as answer_is_edited
       FROM transcript_questions q
       LEFT JOIN transcript_answers a ON a.question_id = q.id
       WHERE q.transcript_id = ?
       ORDER BY q.display_order ASC`
    )
    .all(String(header.id)) as Array<Record<string, unknown>>;

  return {
    id: String(header.id),
    interview_id: String(header.interview_id),
    candidate_id: String(header.candidate_id),
    evaluator_id: header.evaluator_id ? String(header.evaluator_id) : null,
    provider: String(header.provider),
    status: String(header.status),
    consentObtained: Boolean(header.consent_obtained),
    consent_timestamp: header.consent_timestamp ? String(header.consent_timestamp) : null,
    summary_notes: String(header.summary_notes || ''),
    created_at: String(header.created_at),
    updated_at: String(header.updated_at),
    finalized_at: header.finalized_at ? String(header.finalized_at) : null,
    applied_position: String(header.applied_position),
    scheduled_start: header.scheduled_start ? String(header.scheduled_start) : null,
    duration_mins: Number(header.duration_mins || 60),
    interview_status: String(header.interview_status),
    meeting_platform: header.meeting_platform ? String(header.meeting_platform) : null,
    candidate_name: String(header.candidate_name),
    client_name: String(header.client_name),
    evaluator_name: header.evaluator_name ? String(header.evaluator_name) : null,
    evaluator_employee_id: header.evaluator_employee_id ? String(header.evaluator_employee_id) : null,
    rawUtterances: JSON.parse(String(header.raw_utterances_json || '[]')),
    editHistory: JSON.parse(String(header.edit_history_json || '[]')),
    questions: questions.map((q) => ({
      id: String(q.id),
      transcriptId: String(q.transcript_id),
      parentQuestionId: q.parent_question_id ? String(q.parent_question_id) : null,
      questionNumber: String(q.question_number),
      displayOrder: Number(q.display_order),
      questionText: String(q.question_text),
      questionTimestamp: String(q.question_timestamp),
      speakerName: String(q.speaker_name),
      status: String(q.status),
      originalText: String(q.original_text),
      isEdited: Boolean(q.is_edited),
      answer: q.answer_id
        ? {
            id: String(q.answer_id),
            answerText: String(q.answer_text),
            answerStartTimestamp: String(q.answer_start_timestamp),
            answerEndTimestamp: String(q.answer_end_timestamp),
            answerDurationSecs: Number(q.answer_duration_secs),
            speakerName: String(q.answer_speaker_name),
            originalText: String(q.answer_original_text),
            isEdited: Boolean(q.answer_is_edited),
          }
        : null,
    })),
  };
}
