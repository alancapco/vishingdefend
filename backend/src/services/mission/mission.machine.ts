import { createMachine, assign } from 'xstate';

export type MissionState =
  | 'idle'
  | 'assigned'
  | 'engaging'
  | 'extracting'
  | 'awaiting_adjudication'
  | 'verified'
  | 'exported'
  | 'completed'
  | 'halted'
  | 'failed';

export type MissionEvent =
  | { type: 'START' }
  | { type: 'ENGAGE' }
  | { type: 'EXTRACT' }
  | { type: 'ADJUDICATE' }
  | { type: 'VERIFY' }
  | { type: 'EXPORT' }
  | { type: 'COMPLETE' }
  | { type: 'HALT' }
  | { type: 'FAIL'; error: string };

export interface MissionContext {
  missionId: string;
  caseId: string;
  personaId: string;
  targetId: string;
  extractionGoal: string;
  transcript: any[];
  artefacts: any[];
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
}

export const missionMachine = createMachine({
  id: 'mission',
  initial: 'idle',
  types: {} as {
    context: MissionContext;
    events: MissionEvent;
  },
  context: {
    missionId: '',
    caseId: '',
    personaId: '',
    targetId: '',
    extractionGoal: '',
    transcript: [],
    artefacts: [],
  },
  states: {
    idle: {
      on: {
        START: {
          target: 'assigned',
          actions: assign({
            startedAt: () => new Date(),
          }),
        },
      },
    },
    assigned: {
      on: {
        ENGAGE: 'engaging',
        HALT: 'halted',
      },
    },
    engaging: {
      on: {
        EXTRACT: 'extracting',
        HALT: 'halted',
        FAIL: {
          target: 'failed',
          actions: assign({
            error: ({ event }) => event.error,
          }),
        },
      },
    },
    extracting: {
      on: {
        ADJUDICATE: 'awaiting_adjudication',
        COMPLETE: {
          target: 'completed',
          actions: assign({
            completedAt: () => new Date(),
          }),
        },
        HALT: 'halted',
        FAIL: {
          target: 'failed',
          actions: assign({
            error: ({ event }) => event.error,
          }),
        },
      },
    },
    awaiting_adjudication: {
      on: {
        VERIFY: 'verified',
        HALT: 'halted',
      },
    },
    verified: {
      on: {
        EXPORT: 'exported',
        COMPLETE: {
          target: 'completed',
          actions: assign({
            completedAt: () => new Date(),
          }),
        },
      },
    },
    exported: {
      on: {
        COMPLETE: {
          target: 'completed',
          actions: assign({
            completedAt: () => new Date(),
          }),
        },
      },
    },
    completed: {
      type: 'final',
    },
    halted: {
      type: 'final',
    },
    failed: {
      type: 'final',
    },
  },
});
