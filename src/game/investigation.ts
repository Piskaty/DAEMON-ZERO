import type { MissionRuntimeState } from './types';
import type { Pin } from './journal';

interface Exhibit extends Pin {
  when: (s: MissionRuntimeState) => boolean;
}
export interface CaseFile {
  question: string;
  findings: [string, string, string];
  answer: number;
  pair: [string, string];
  rebuttal: string;
  leads: string[];
  exhibits: Exhibit[];
}
export const cases: Partial<Record<number, CaseFile>> = {
  1: {
    question: 'What did the flood hide?',
    findings: ['A gateway restart', 'Two hits from the same source', 'A failed health check'],
    answer: 1,
    pair: ['sync', 'shadow'],
    rebuttal: 'Match the source on the two critical events. A health check only appears once.',
    leads: [
      'Inspect the alert log on localhost.',
      'Pin two events that belong together.',
      'Repair filterAlerts.ts and run it with Ctrl+Enter.',
    ],
    exhibits: [
      {
        op: 1,
        id: 'ticket',
        label: '02:14 · Maya',
        body: 'The client says the flood took everything down. The traffic counter never stopped.',
        when: () => true,
      },
      {
        op: 1,
        id: 'sync',
        label: '02:11:07 · Severity 5',
        body: '10.42.9.88   /internal/meridian/sync   EXFIL',
        when: (s) => !!s.flags['read:localhost:/var/log/soc-alerts.log'],
      },
      {
        op: 1,
        id: 'health',
        label: '02:11:14 · Severity 3',
        body: '10.42.1.12   /healthz   NOISE_FLOOD',
        when: (s) => !!s.flags['read:localhost:/var/log/soc-alerts.log'],
      },
      {
        op: 1,
        id: 'shadow',
        label: '02:11:11 · Severity 4',
        body: '10.42.9.88   /internal/meridian/shadow-key   AUTH_BYPASS',
        when: (s) => !!s.flags['read:localhost:/var/log/soc-alerts.log'],
      },
    ],
  },
  2: {
    question: 'Who was supposed to find the invitation?',
    findings: ['An automated service', 'Maya', 'Kieran'],
    answer: 2,
    pair: ['cron', 'invite'],
    rebuttal: 'Check the name beside the scheduled task against the decoded invitation.',
    leads: [
      'Visit edge-gw-01 and read its schedule.',
      'Return to localhost to run decodeDrop.ts.',
      'Connect the note in the schedule to the decoded message.',
    ],
    exhibits: [
      {
        op: 2,
        id: 'call',
        label: '02:26 · Shift change',
        body: 'Maya picked up the previous ticket. You took over at two.',
        when: () => true,
      },
      {
        op: 2,
        id: 'cron',
        label: 'Every five minutes · Schedule',
        body: '“Hello, Kieran. Do not delete me. Decode me.” Signed 0x00.',
        when: (s) => !!s.flags['schedule:edge-gw-01'],
      },
      {
        op: 2,
        id: 'invite',
        label: '0x00 · Invitation',
        body: 'An invitation to #null_collective. The token contains Clara’s name.',
        when: (s) => !!s.flags.m02Verified,
      },
    ],
  },
  3: {
    question: 'What do you tell the review board?',
    findings: ['The audit entries were forged', 'Maya exported the keys', 'The camera clock is wrong'],
    answer: 0,
    pair: ['still', 'signatures'],
    rebuttal:
      'A username alone proves very little. Compare the time on the photograph with the signature report.',
    leads: [
      'Look at the image Maya sent.',
      'Inspect the audit and the signing record.',
      'Run verifyAuditChain.ts and compare its report with the photo.',
    ],
    exhibits: [
      {
        op: 3,
        id: 'still',
        label: '02:10:04 · Lobby camera',
        body: 'Maya at the vending machine downstairs. Her phone is in one hand, two coffees in the other.',
        photo: true,
        when: (s) => !!s.flags.photo,
      },
      {
        op: 3,
        id: 'accusation',
        label: '03:02 · Internal affairs',
        body: 'The account name appears twice. Security froze the badge pending review.',
        when: () => true,
      },
      {
        op: 3,
        id: 'audit',
        label: '02:10 · Access record',
        body: 'Rows 2 and 4 carry the same account name, svc-maya. The first is stamped 02:10:04.',
        when: (s) => !!s.flags['read:edge-gw-01:/var/log/audit-events.jsonl'],
      },
      {
        op: 3,
        id: 'signatures',
        label: 'Lab · Signature report',
        body: 'The signatures on rows 2 and 4 fail the trusted key check. Every other row passes.',
        when: (s) => !!s.flags.m03Verified,
      },
    ],
  },
};

// First-person prompts replace instructions that previously gave the discovery away.
export const nightLines = [
  '',
  'Rain on the glass. The washers downstairs have been spinning in time with the alarms.',
  'Someone left a message on the gateway. Every five minutes, like clockwork.',
  'Maya’s badge went red. Two coffees are still warm on my desk.',
  'A familiar name in a forgotten change. The original author is still awake.',
  'The first burst crosses the wire. Put the headphones on.',
  'A key turns in the downstairs door. Three knocks, then two.',
  'Clara’s case was supposed to be closed. Her name is still here.',
  'Two clocks, one decision. Which one does the ledger believe?',
  'I lost three hours. Someone left the monitor on.',
  'Two vaults in the dark. One looks suspiciously inviting.',
  'Someone numbered the pieces. Someone else switched one.',
  'A light under the bottom drawer. I don’t remember putting anything there.',
  'Four machines. Somewhere along the line Elena is listening.',
  'A green check mark. The build looks perfect. Read the small print.',
  'Elena is on the other end of the line. She knows that I know.',
  'The whole city is waiting for three machines to agree.',
  'My hands are in my lap. Someone is still typing.',
  'It’s nearly morning. I know what each file will do. I have to live with one.',
];

export const phoneCalls: Record<number, [string, string, string, string, string]> = {
  1: [
    'Maya',
    'Can you still see the east platform from yours?',
    'I’m on it',
    'Send the ticket',
    'Good. Because according to this, nothing’s moving. Check the alert log on localhost.',
  ],
  2: [
    'Maya',
    'did you see the name on the schedule?',
    'I saw it',
    'What name?',
    'I put a copy of the shift log on your board.',
  ],
  3: [
    'Maya',
    'kieran. they froze my badge. they say i exported something at 02:10. i was downstairs getting your coffee.',
    'Send the photo',
    'I believe you',
    'Check the lobby camera. I’ve sent the still.',
  ],
  6: [
    'Nadia',
    'someone followed me home. did you hear the knock?',
    'I heard it',
    'Stay inside',
    'There’s something under the door.',
  ],
  9: [
    'Maya',
    'i tried calling three times. are your speakers working?',
    'Check the line',
    'I’m awake',
    'Let’s try a sound check.',
  ],
  12: [
    'Nadia',
    'your own address is on the relay. what did you leave in that room?',
    'Check the drawer',
    'Check the clock',
    'Don’t let him finish your sentences.',
  ],
  17: [
    'Maya',
    'i can hear another keyboard on your end.',
    'It’s just me',
    'Stay on the line',
    'Don’t leave him in charge.',
  ],
};
