import React from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Link,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import ContactSupportOutlinedIcon from '@mui/icons-material/ContactSupportOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutlineOutlined';
import { PageTransition } from '../components/PageTransition';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS, UserRole } from '../types';

export const HelpSupportPage: React.FC = () => {
  const { currentUser } = useAuth();
  const role = currentUser?.role;
  const roleLabel = role ? ROLE_LABELS[role] : 'your role';

  const candidateHelp =
    role === UserRole.MAIN_ADMIN || role === UserRole.RECRUITER
      ? 'Open Candidate Management (Superadmin) or Candidates (Recruiter), then select Add Candidate. Candidate create access is still controlled by your assigned permissions.'
      : 'Candidate creation is restricted by role and permissions. If you need a candidate added, contact an administrator or a recruiter who has create access.';

  const availabilityHelp =
    role === UserRole.RECRUITER
      ? 'Open Evaluator Availability to review availability for evaluators in your request workflow.'
      : role === UserRole.EVALUATOR_ADMIN
        ? 'Open Availability Management to review and manage evaluator availability.'
        : role === UserRole.EVALUATOR
          ? 'Open Calendar to review your schedule and availability.'
          : `Availability tools are limited to roles with scheduling access. If they are not in your navigation, ask an administrator about access for ${roleLabel}.`;

  const rescheduleHelp =
    role === UserRole.RECRUITER
      ? 'Open Evaluation Requests. A Reschedule action appears for eligible scheduled or assigned requests.'
      : role === UserRole.EVALUATOR
        ? 'Open the interview details and use Request Reschedule when that action is available. The request is sent to the Technical Evaluator Admin.'
        : role === UserRole.EVALUATOR_ADMIN
            ? 'If Calendar or Evaluations are available to your role, open the scheduled evaluation and use its reschedule action. The application rechecks scheduling conflicts and buffers.'
            : role === UserRole.MAIN_ADMIN
              ? 'If Calendar or Interviews are available to your role, open the scheduled interview and use its reschedule action. The application rechecks scheduling conflicts and buffers.'
              : 'Rescheduling is handled by users with scheduling access. Contact your recruiter or Technical Evaluator Admin to request a change.';

  const feedbackHelp =
    role === UserRole.EVALUATOR
      ? 'Use Evaluation History to review your submitted evaluations, or Submit Feedback to complete an outstanding evaluation.'
      : role === UserRole.RECRUITER
        ? 'Open Feedback & Evaluation Sheets to view feedback shared for your candidates.'
        : role === UserRole.EVALUATOR_ADMIN
          ? 'Open Evaluation Review & Approval to review submitted evaluator feedback.'
          : 'Feedback visibility depends on your assigned permissions. Use the feedback or evaluation links shown in your navigation.';

  const reportHelp =
    role === UserRole.EVALUATOR_ADMIN
      ? 'Open Reports & Analytics to review available evaluation and operational reports.'
      : role === UserRole.FINANCE_AUDITOR
        ? 'Open Reports to review reports available to Finance & Billing Auditor accounts.'
        : 'Reports are available only when enabled for your role. If Reports is not in your navigation, contact an administrator about access.';

  const faqItems: { question: string; answer: React.ReactNode }[] = [
    {
      question: 'How do I add a new candidate?',
      answer: candidateHelp,
    },
    {
      question: "How do I upload a candidate's resume and job description?",
      answer: 'In the candidate form, use the resume and job-description upload areas. The form accepts PDF or DOCX files up to 10 MB for these uploads. Review extracted information and complete any fields that still need details before saving.',
    },
    {
      question: 'How do I submit an evaluation request?',
      answer: role === UserRole.RECRUITER
        ? 'Open Evaluation Requests and select New Evaluation Request. Choose an eligible candidate, provide the requested schedule and interview details, then submit.'
        : 'Evaluation requests are created by users with request-creation access, typically through Evaluation Requests > New Evaluation Request. If that section is not in your navigation, your role does not currently have access to create requests.',
    },
    {
      question: 'How can I check evaluator availability?',
      answer: availabilityHelp,
    },
    {
      question: 'How can I reschedule an evaluation?',
      answer: rescheduleHelp,
    },
    {
      question: 'Where can I view submitted evaluation feedback?',
      answer: feedbackHelp,
    },
    {
      question: 'How can I access evaluation reports?',
      answer: reportHelp,
    },
    {
      question: 'How do I manage my profile and preferences?',
      answer: 'Open the profile menu in the top-right corner and choose My Profile to update profile information, or Preferences to change appearance and workspace settings.',
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 750 }}>
          Help &amp; Support
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Find answers to common questions or reach the application support team.
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
          gap: 2,
          mb: 3,
        }}
      >
        <SupportCard
          icon={<MailOutlineIcon />}
          title="Email Support"
          value={
            <Link href="mailto:support@sylvaeval.example" underline="hover" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
              support@sylvaeval.example
            </Link>
          }
          description={
            <Stack spacing={0.5}>
              <Typography variant="caption" sx={{ color: 'var(--color-pending-text)', fontWeight: 700 }}>
                DEMO / TEST contact details
              </Typography>
              <Typography variant="body2">
                Alternative:{' '}
                <Link href="mailto:helpdesk@sylvaeval.example" underline="hover" sx={{ overflowWrap: 'anywhere' }}>
                  helpdesk@sylvaeval.example
                </Link>
              </Typography>
              <Typography variant="body2">Monday-Friday, 9:30 AM-6:30 PM IST</Typography>
            </Stack>
          }
        />
        <SupportCard
          icon={<ContactSupportOutlinedIcon />}
          title="Support Desk"
          value={
            <Link href="tel:+919000012345" underline="hover" sx={{ fontWeight: 700 }}>
              +91 90000 12345
            </Link>
          }
          description={
            <Stack spacing={0.5}>
              <Typography variant="caption" sx={{ color: 'var(--color-pending-text)', fontWeight: 700 }}>
                DEMO / TEST contact numbers
              </Typography>
              <Typography variant="body2">
                Alternate:{' '}
                <Link href="tel:+919000012346" underline="hover">
                  +91 90000 12346
                </Link>
              </Typography>
              <Typography variant="body2">Monday-Friday · 9:30 AM-6:30 PM IST</Typography>
              <Typography variant="body2">Time zone: Asia/Kolkata</Typography>
            </Stack>
          }
        />
        <SupportCard
          icon={<FactCheckOutlinedIcon />}
          title="Support Guidelines"
          value="Help us investigate"
          description="Include your login role, affected module, what you expected, what happened, steps to reproduce it, and relevant screenshots. Never include passwords, authentication codes, tokens, or unnecessary sensitive candidate information."
        />
      </Box>

      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" component="h2" sx={{ fontWeight: 700, mb: 1.5 }}>
          Frequently Asked Questions
        </Typography>
        <Stack spacing={1}>
          {faqItems.map(({ question, answer }, index) => (
            <Accordion
              key={question}
              disableGutters
              sx={{
                border: '1px solid var(--color-border)',
                borderRadius: '10px !important',
                background: 'var(--color-bg-card-gloss)',
                '&:before': { display: 'none' },
                '&.Mui-expanded': { my: 0 },
              }}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                aria-controls={`help-faq-${index}-answer`}
                id={`help-faq-${index}-question`}
                sx={{ px: 2, minHeight: 52, '& .MuiAccordionSummary-content': { my: 1.25 } }}
              >
                <Typography variant="body2" sx={{ fontWeight: 650 }}>
                  {question}
                </Typography>
              </AccordionSummary>
              <AccordionDetails id={`help-faq-${index}-answer`} sx={{ px: 2, pt: 0, pb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  {answer}
                </Typography>
              </AccordionDetails>
            </Accordion>
          ))}
        </Stack>
      </Box>

      <Paper
        variant="outlined"
        sx={{
          p: { xs: 2, sm: 2.5 },
          borderRadius: 2,
          background: 'var(--color-bg-card-gloss)',
        }}
      >
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 0.5 }}>
          Still Need Help?
        </Typography>
        <Typography variant="body2" color="text.secondary">
          The email addresses and phone numbers above are DEMO / TEST contacts only. For real assistance,
          contact your application administrator through your organization&apos;s established support channel.
        </Typography>
      </Paper>
    </PageTransition>
  );
};

function SupportCard({
  icon,
  title,
  value,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  value: React.ReactNode;
  description: React.ReactNode;
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        height: '100%',
        p: 2,
        borderRadius: 2,
        background: 'var(--color-bg-card-gloss)',
      }}
    >
      <Stack direction="row" spacing={1.25} sx={{ mb: 1.25, alignItems: 'center' }}>
        <Box
          sx={{
            width: 36,
            height: 36,
            display: 'grid',
            placeItems: 'center',
            borderRadius: 1.5,
            color: 'var(--color-primary)',
            background: 'var(--color-primary-soft-bg)',
            '& svg': { fontSize: 20 },
          }}
        >
          {icon}
        </Box>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
      </Stack>
      <Typography component="div" variant="body2" sx={{ fontWeight: 650, mb: 0.5 }}>
        {value}
      </Typography>
      <Box sx={{ color: 'text.secondary', typography: 'body2' }}>
        {description}
      </Box>
    </Paper>
  );
}
