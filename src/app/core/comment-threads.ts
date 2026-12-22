import { SubmissionComment } from './models';

/** A comment and its replies, oldest first. Resolving applies to the whole thread. */
export interface CommentThread {
  root: SubmissionComment;
  replies: SubmissionComment[];
}

/** Groups comments (oldest first) into threads. A reply whose thread is gone starts its own. */
export function toThreads(comments: readonly SubmissionComment[]): CommentThread[] {
  const threads = new Map<number, CommentThread>();
  for (const c of comments) {
    const parent = c.reply_to === null ? undefined : threads.get(c.reply_to);
    if (parent) parent.replies.push(c);
    else threads.set(c.id, { root: c, replies: [] });
  }
  return [...threads.values()];
}

/** The thread must be resolved before the submission can be approved. */
export const needsResolving = (t: CommentThread): boolean => !t.root.resolved && !t.root.bot;

export const openThreadCount = (comments: readonly SubmissionComment[]): number =>
  toThreads(comments).filter(needsResolving).length;
