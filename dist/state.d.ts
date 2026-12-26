import { type Static } from "@earendil-works/pi-schema";
import type { Task, TodoAction, TaskStatus, TodoState } from "./types.js";
/**
 * Reducer outcome. Closed tagged union: a new action must extend this union AND
 * `changesState` (compiler-enforced exhaustive), so every action decides whether
 * it persists a snapshot.
 *
 * `error` carries its message in-band so callers can branch on
 * `op.kind === "error"` without a side-channel boolean.
 */
export type Op = {
    kind: "create";
    taskIds: number[];
} | {
    kind: "update";
    id: number;
    fromStatus: TaskStatus;
    toStatus: TaskStatus;
    changed: boolean;
} | {
    kind: "delete";
    id: number;
    subject: string;
} | {
    kind: "list";
    statusFilter?: TaskStatus;
} | {
    kind: "get";
    task: Task;
} | {
    kind: "clear";
    count: number;
} | {
    kind: "error";
    message: string;
};
/**
 * True when `op` changed the task state — the calls whose post-change snapshot
 * must be persisted for replay. Reads, failures and a no-effect `update` leave
 * state untouched.
 */
export declare function changesState(op: Op): boolean;
/**
 * The tool's parameter schema. Every `description` doubles as LLM-facing prompt
 * copy, so the wording is part of the tool's behaviour.
 */
export declare const TodoParamsSchema: import("@earendil-works/pi-schema").Schema<{
    action?: "clear" | "create" | "delete" | "get" | "list" | "update" | undefined;
    subject?: string | undefined;
    description?: string | undefined;
    activeForm?: string | undefined;
    status?: "completed" | "deleted" | "in_progress" | "pending" | undefined;
    blockedBy?: number[] | undefined;
    addBlockedBy?: number[] | undefined;
    removeBlockedBy?: number[] | undefined;
    id?: number | undefined;
    note?: string | undefined;
    tasks?: {
        subject: string;
        description?: string | undefined;
        activeForm?: string | undefined;
        blockedBy?: number[] | undefined;
    }[] | undefined;
}>;
export type TodoParams = Static<typeof TodoParamsSchema>;
/** The result of {@link applyTodo}: the state after the call, what it did. */
export type TodoResult = {
    state: TodoState;
    op: Op;
} & ({
    action: TodoAction;
} | {
    action?: undefined;
});
/**
 * Pure reducer: (state, params) → (state, op). Formatting belongs to the tool's
 * response envelope and persistence to the log; validation stays in-reducer so
 * every invariant is enforced before any state is written.
 *
 * The result also carries `action`: the action the call took, with a left-out
 * `action` filled in as `create`. The tool records it in the snapshot. Only the
 * error raised when a call names no action at all leaves it out.
 */
export declare function applyTodo(state: TodoState, params: TodoParams): TodoResult;
