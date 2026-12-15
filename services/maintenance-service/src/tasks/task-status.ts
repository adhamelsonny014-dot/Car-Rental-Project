export const TASK_TYPES = ['oil', 'tires', 'inspection', 'repair'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

/** Shared status contract (docs/CS425_Work_Order.pdf): scheduled -> in_progress -> done */
export const TASK_STATUSES = ['scheduled', 'in_progress', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  scheduled: ['in_progress'],
  in_progress: ['done'],
  done: [],
};

export const canTransitionTask = (from: TaskStatus, to: TaskStatus) => TASK_TRANSITIONS[from].includes(to);
