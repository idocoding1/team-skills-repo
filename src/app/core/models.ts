export type Role = 'employee' | 'team_lead';

export type Client = 'claude' | 'codex';

/** global = useful in every project; project = belongs to one customer project. */
export type SkillScope = 'global' | 'project';

export interface User {
  id: number;
  username: string;
  display_name: string;
  role: Role;
}

export interface FileEntry {
  path: string;
  size: number;
  sha256: string;
}

export interface SkillSummary {
  name: string;
  description: string;
  scope: SkillScope;
  /** Customer project the skill belongs to; null for global skills. */
  project: string | null;
  category: string;
  framework: string;
  technology: string;
  use_case: string;
  tags: string[];
  clients: Client[];
  version: string;
  status: string;
  content_hash: string;
  commit_sha: string;
  published_at: string;
  portable: boolean;
  client_status: Record<string, string>;
  /** How many team members starred the skill (GitHub-style ★). */
  stars: number;
}

/** A published version as the engine stores it; stars are added per request. */
export type StoredSkill = Omit<SkillDetail, 'stars' | 'starred'>;

/** A skill's stars as seen by the signed-in user (also the answer to starring or unstarring). */
export interface StarState {
  stars: number;
  starred: boolean;
}

export interface Compatibility {
  instruction_only: boolean;
  client_specific_free: boolean;
  portable: boolean;
  notes: string[];
  clients: Record<string, { label: string; status: string }>;
  checks_performed: string[];
}

export interface SkillVersion {
  version: string;
  content_hash: string;
  commit_sha: string;
  published_at: string;
  file_count: number;
  size_bytes: number;
  changelog: string | null;
}

export interface ApprovalHistoryEntry {
  submission_id: number;
  version: string;
  decision: string;
  reviewer: string;
  submitted_by: string;
  comment: string;
  content_hash: string;
  commit_sha: string | null;
  created_at: string;
}

export interface SkillDetail extends SkillSummary {
  /** Whether the signed-in user starred the skill. */
  starred: boolean;
  selected_version: string;
  skill_md: string;
  body: string;
  files: FileEntry[];
  compatibility: Compatibility;
  owner: string | null;
  versions: SkillVersion[];
  approval_history: ApprovalHistoryEntry[];
}

export interface FacetValue {
  value: string;
  count: number;
}

export interface Facets {
  project: FacetValue[];
  category: FacetValue[];
  framework: FacetValue[];
  technology: FacetValue[];
  use_case: FacetValue[];
  client: FacetValue[];
  tags: FacetValue[];
}

export interface ValidationCheck {
  id: string;
  level: 'pass' | 'warn' | 'fail';
  message: string;
}

export interface Approval {
  id: number;
  decision: 'approved' | 'rejected';
  comment: string;
  content_hash: string;
  commit_sha: string | null;
  created_at: string;
  reviewer: User;
}

export type SubmissionStatus =
  | 'pending'
  | 'approved'
  | 'published'
  | 'rejected'
  | 'publish_failed'
  | 'integrity_failed';

/** Link between a submission and its pull request in the skills repository. */
export interface GitHubPullRequest {
  number: number;
  url: string;
  branch: string;
}

export interface Submission {
  id: number;
  skill_name: string;
  version: string;
  description: string;
  status: SubmissionStatus;
  content_hash: string;
  original_filename: string;
  is_update: boolean;
  metadata: {
    scope: SkillScope;
    project: string | null;
    category: string;
    framework: string;
    technology: string;
    use_case: string;
    tags: string[];
    clients: Client[];
    changelog?: string | null;
    version: string;
  };
  validation: ValidationCheck[];
  compatibility: Compatibility;
  files: FileEntry[];
  publish_error: string | null;
  /** Pull request in the skills repository, when GitHub sync is on (Settings). */
  github?: GitHubPullRequest | null;
  created_at: string;
  updated_at: string;
  submitter: User;
  approvals: Approval[];
}

export interface SubmissionDetail extends Submission {
  skill_md: string;
}

/** A comment in a submission's discussion: a comment on its pull request. GET /api/submissions/:id/comments */
export interface SubmissionComment {
  id: number;
  author: User;
  /** Markdown. */
  body: string;
  created_at: string;
  /** The comment on github.com; null without GitHub sync. */
  url: string | null;
  /** The comment that started the thread this one replies in; null when it starts a thread. */
  reply_to: number | null;
  /** The thread is resolved (set on the comment that started it). */
  resolved: boolean;
  /** Written by an app (e.g. a deploy bot): shown, but never needs resolving. */
  bot: boolean;
}

export interface AuditEvent {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  created_at: string;
  actor: User | null;
}

export interface Stats {
  published_skills: number;
  pending_submissions: number;
  my_open_submissions: number;
  categories: number;
  head_commit: string | null;
  recent_activity: AuditEvent[];
}

export type FileChangeStatus = 'added' | 'modified' | 'removed' | 'unchanged';

/** One file in a submission compared with the latest older published version. */
export interface FileChange {
  path: string;
  status: FileChangeStatus;
  old_text: string | null;
  new_text: string | null;
}

export interface MetadataChange {
  field: string;
  old: string | null;
  new: string | null;
}

/** GET /api/submissions/:id/compare */
export interface SubmissionCompare {
  /** Published version the submission is compared against; null for a new skill. */
  base_version: string | null;
  head_version: string;
  files: FileChange[];
  metadata: MetadataChange[];
}

/** A team project (customer account) that skills are organized by. GET /api/projects */
export interface Project {
  name: string;
  description: string | null;
  /** Published skills in this project. */
  skills: number;
  /** Submissions waiting for review in this project. */
  pending: number;
}
