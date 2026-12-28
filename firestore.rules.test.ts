/**
 * Security Rule Verification Spec — Dirty Dozen Test Matrix
 * Matches invariants defined in security_spec.md and firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  note: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read',
    path: '/users/alice/tasks/t1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    note: 'isVerifiedOwner requires request.auth != null',
  },
  {
    id: 2,
    name: 'Cross-user journal read',
    path: '/users/alice/journalEntries/j1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    note: 'request.auth.uid == userId blocks bob from reading alice',
  },
  {
    id: 3,
    name: 'Cross-user reflections list',
    path: '/users/alice/reflections',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    note: 'allow list checks both isVerifiedOwner and resource.data.ownerId',
  },
  {
    id: 4,
    name: 'Unverified email profile create',
    path: '/users/unverified',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    note: 'request.auth.token.email_verified == true required',
  },
  {
    id: 5,
    name: 'Owner identity spoofing',
    path: '/users/bob/tasks/t1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    note: 'ownerId must equal both userId path var and request.auth.uid',
  },
  {
    id: 6,
    name: 'Shadow field on profile create',
    path: '/users/alice',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    note: 'hasOnly blocks unexpected fields such as isAdmin',
  },
  {
    id: 7,
    name: 'Shadow field on task update',
    path: '/users/alice/tasks/t1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    note: 'affectedKeys().hasOnly blocks unexpected role field',
  },
  {
    id: 8,
    name: 'Document ID poisoning',
    path: '/users/alice/tasks/invalid$id$with$symbols',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    note: 'isValidId requires ^[a-zA-Z0-9_\\-]+$ and <= 128 chars',
  },
  {
    id: 9,
    name: 'Value poisoning on PIN',
    path: '/users/alice',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    note: 'pinCode must be 4 numeric digits matching ^[0-9]{4}$',
  },
  {
    id: 10,
    name: 'Client timestamp spoofing',
    path: '/users/alice/tasks/t1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    note: 'updatedAt must strictly equal request.time',
  },
  {
    id: 11,
    name: 'Unbounded people array',
    path: '/users/alice/tasks/t1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    note: 'people list size capped at 10',
  },
  {
    id: 12,
    name: 'Invalid sketch data URL',
    path: '/users/alice/journalEntries/j1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    note: 'sketchDataUrl must match PNG base64 regex and <= 250000 chars',
  },
];
