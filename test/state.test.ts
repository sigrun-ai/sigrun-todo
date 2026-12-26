import { describe, expect, it } from "vitest";
import {
	applyTodo,
	changesState,
	type Op,
	type TodoParams,
	TodoParamsSchema,
} from "../src/state.js";
import { EMPTY_STATE, type TodoState } from "../src/types.js";

/** Create one task and return the resulting state plus its id. */
function createOne(state: TodoState, subject: string): { state: TodoState; id: number } {
	const result = applyTodo(state, { action: "create", subject });
	if (result.op.kind !== "create") throw new Error(`expected a create op, got ${JSON.stringify(result.op)}`);
	return { state: result.state, id: result.op.taskIds[0] as number };
}

/** Create tasks #1..#count, so tests can start from a populated list. */
function seed(count: number): TodoState {
	let state = EMPTY_STATE;
	for (let i = 1; i <= count; i++) state = createOne(state, `Task ${i}`).state;
	return state;
}

function expectError(op: Op): string {
	expect(op.kind).toBe("error");
	if (op.kind !== "error") throw new Error("unreachable");
	return op.message;
}

/**
 * A schema's declared properties, read as JSON. pi-schema's `Schema<T>` is
 * deliberately opaque (its brand carries the value type, not the JSON), so a
 * test that asserts on the emitted structure casts once here.
 */
function propertiesOf(schema: unknown): Record<string, unknown> {
	return (schema as { properties?: Record<string, unknown> }).properties ?? {};
}

describe("create", () => {
	it("allocates ids from 1 and advances nextId", () => {
		const result = applyTodo(EMPTY_STATE, { action: "create", subject: "Write the reducer" });

		expect(result.op).toEqual({ kind: "create", taskIds: [1] });
		expect(result.state.nextId).toBe(2);
		expect(result.state.tasks).toEqual([{ id: 1, subject: "Write the reducer", status: "pending" }]);
		expect(changesState(result.op)).toBe(true);
	});

	it("stores description, activeForm and blockedBy", () => {
		const first = createOne(EMPTY_STATE, "Design");
		const result = applyTodo(first.state, {
			action: "create",
			subject: "Implement",
			description: "Write the reducer",
			activeForm: "writing the reducer",
			blockedBy: [first.id],
		});

		expect(result.op).toEqual({ kind: "create", taskIds: [2] });
		expect(result.state.tasks[1]).toEqual({
			id: 2,
			subject: "Implement",
			description: "Write the reducer",
			activeForm: "writing the reducer",
			status: "pending",
			blockedBy: [1],
		});
	});

	it("creates a batch with sequential ids", () => {
		const result = applyTodo(EMPTY_STATE, {
			action: "create",
			tasks: [{ subject: "One" }, { subject: "Two", activeForm: "doing two" }, { subject: "Three" }],
		});

		expect(result.op).toEqual({ kind: "create", taskIds: [1, 2, 3] });
		expect(result.state.nextId).toBe(4);
		expect(result.state.tasks.map((task) => task.subject)).toEqual(["One", "Two", "Three"]);
		expect(result.state.tasks.every((task) => task.status === "pending")).toBe(true);
	});

	it("rejects a create without a subject", () => {
		const result = applyTodo(EMPTY_STATE, { action: "create" });

		expect(expectError(result.op)).toBe("subject required for create");
		expect(result.state).toBe(EMPTY_STATE);
	});

	// A call may leave `action` out: `tasks[]` alone is a create, the only
	// thing it can mean. This is the call models got wrong most often.
	describe("with no action", () => {
		it("treats a bare tasks[] as a create and reports the action it took", () => {
			const result = applyTodo(EMPTY_STATE, { tasks: [{ subject: "One" }, { subject: "Two" }] });

			expect(result.op).toEqual({ kind: "create", taskIds: [1, 2] });
			expect(result.action).toBe("create");
		});

		it("treats a bare subject as a create", () => {
			const result = applyTodo(EMPTY_STATE, { subject: "Write the reducer" });

			expect(result.op).toEqual({ kind: "create", taskIds: [1] });
			expect(result.action).toBe("create");
		});

		it("rejects a bare tasks[] given with a top-level subject", () => {
			const result = applyTodo(EMPTY_STATE, { subject: "One", tasks: [{ subject: "Two" }] });

			expect(expectError(result.op)).toBe("create requires subject or tasks[], not both");
			expect(result.state).toBe(EMPTY_STATE);
		});

		it("rejects an empty bare tasks[]", () => {
			const result = applyTodo(EMPTY_STATE, { tasks: [] });

			expect(expectError(result.op)).toBe("tasks[] must be non-empty");
		});

		it("rejects a bare tasks[] carrying a field that belongs on each item", () => {
			const result = applyTodo(EMPTY_STATE, {
				description: "belongs on an item",
				tasks: [{ subject: "One" }],
			});

			expect(expectError(result.op)).toBe(
				"create with tasks[] takes description on each item, not at the top level",
			);
		});

		it("rejects a call with neither action, tasks[] nor subject, and names the actions", () => {
			const result = applyTodo(EMPTY_STATE, {});

			expect(expectError(result.op)).toBe(
				"action is required: one of create, update, list, get, delete, clear",
			);
			expect(result.state).toBe(EMPTY_STATE);
		});

		it("does not infer an action from any other field, so a bare status is not a list", () => {
			const before = seed(2);
			const result = applyTodo(before, { status: "pending" });

			expect(result.op.kind).toBe("error");
			// The same object back: a rejected call leaves the state untouched.
			expect(result.state).toBe(before);
		});

		// A bare call is a create only when it is shaped exactly like one. A
		// field that belongs to another action means the call was meant for that
		// action: reading it as a create would silently do the wrong thing.
		describe("with a field that belongs to another action", () => {
			const REQUIRED = "action is required: one of create, update, list, get, delete, clear";

			// The dangerous case: before `action` became optional this failed
			// loudly. Read as a create, it would ADD a task and ignore the id.
			it("does not turn a rename into a new task", () => {
				const before = seed(2);
				const result = applyTodo(before, { id: 2, subject: "Renamed" });

				expect(expectError(result.op)).toBe(REQUIRED);
				// #2 keeps its name, and no third task appears.
				expect(result.state).toBe(before);
			});

			it.each([
				["id", { subject: "A", id: 2 }],
				["status", { subject: "A", status: "completed" }],
				["note", { subject: "A", note: "why" }],
				["addBlockedBy", { subject: "A", addBlockedBy: [1] }],
				["removeBlockedBy", { subject: "A", removeBlockedBy: [1] }],
			])("rejects a bare subject given with %s", (_field, params) => {
				const before = seed(2);
				const result = applyTodo(before, params as TodoParams);

				expect(expectError(result.op)).toBe(REQUIRED);
				expect(result.state).toBe(before);
			});

			it.each([
				["id", { tasks: [{ subject: "A" }], id: 5 }],
				["status", { tasks: [{ subject: "A" }], status: "completed" }],
				["note", { tasks: [{ subject: "A" }], note: "why" }],
				["addBlockedBy", { tasks: [{ subject: "A" }], addBlockedBy: [1] }],
				["removeBlockedBy", { tasks: [{ subject: "A" }], removeBlockedBy: [1] }],
			])("rejects a bare tasks[] given with %s, so no field is silently dropped", (_field, params) => {
				const before = seed(2);
				const result = applyTodo(before, params as TodoParams);

				expect(expectError(result.op)).toBe(REQUIRED);
				expect(result.state).toBe(before);
			});

			it("still accepts the fields a create uses", () => {
				const result = applyTodo(EMPTY_STATE, {
					subject: "Design",
					description: "Long form",
					activeForm: "designing",
				});

				expect(result.op).toEqual({ kind: "create", taskIds: [1] });
				expect(result.action).toBe("create");
		});

		// The schema does not forbid an unknown field, so one can reach the
		// reducer. The action is not in doubt then, so the error must name the
		// field and not say the action is missing.
		it.each([
			["a single field", { subject: "A", priority: "high" }, "priority"],
			["several fields", { tasks: [{ subject: "A" }], priority: "high", size: 3 }, "priority, size"],
		])("names an unknown field (%s) instead of blaming the action", (_label, params, fields) => {
			const before = seed(2);
			const result = applyTodo(before, params as TodoParams);

			expect(expectError(result.op)).toBe(
				`action is required: one of create, update, list, get, delete, clear (unexpected field: ${fields})`,
			);
			// Refused, so nothing is created and the unknown field is not dropped.
			expect(result.state).toBe(before);
		});

		it("knows every field the schema defines, so none is reported as unknown", () => {
			// A field added to the schema but not to the reducer's list would be
			// reported as "unexpected" on a bare create, which would mislead. So
			// every schema field, on a create-shaped call, gets the plain message.
			const schemaFields = Object.keys(propertiesOf(TodoParamsSchema) as Record<string, unknown>);
			for (const field of schemaFields) {
				// Create fields make the call a create; `action` resolves it. Every
				// other field must be known to the reducer as belonging to another action.
				const createFields = ["action", "subject", "tasks", "description", "activeForm", "blockedBy"];
				if (createFields.includes(field)) continue;
				const message = expectError(applyTodo(seed(2), { subject: "A", [field]: "x" } as TodoParams).op);
				expect(message, field).not.toMatch(/unexpected field/);
			}
		});
		});
	});

	it("rejects a batch whose items block on each other", () => {
		const result = applyTodo(EMPTY_STATE, {
			action: "create",
			tasks: [{ subject: "One" }, { subject: "Two", blockedBy: [1] }],
		});

		expect(expectError(result.op)).toBe(
			"blockedBy: #1 is another item in this batch; create the prerequisite first, then the dependent with blockedBy",
		);
		expect(result.state).toBe(EMPTY_STATE);
	});
});

describe("update", () => {
	it("moves pending to in_progress and reports the change", () => {
		const { state, id } = createOne(EMPTY_STATE, "Write tests");

		const result = applyTodo(state, { action: "update", id, status: "in_progress" });

		expect(result.op).toEqual({
			kind: "update",
			id,
			fromStatus: "pending",
			toStatus: "in_progress",
			changed: true,
		});
		expect(result.state.tasks[0]?.status).toBe("in_progress");
		expect(changesState(result.op)).toBe(true);
	});

	it("reports a same-status update as not changing state", () => {
		const { state, id } = createOne(EMPTY_STATE, "Write tests");

		const result = applyTodo(state, { action: "update", id, status: "pending" });

		expect(result.op).toEqual({
			kind: "update",
			id,
			fromStatus: "pending",
			toStatus: "pending",
			changed: false,
		});
		expect(changesState(result.op)).toBe(false);
		expect(result.state.tasks[0]?.status).toBe("pending");
	});

	it("stores a note and counts it as a change", () => {
		const { state, id } = createOne(EMPTY_STATE, "Write tests");

		const result = applyTodo(state, { action: "update", id, note: "still open because the reducer moved" });

		expect(result.op).toEqual({
			kind: "update",
			id,
			fromStatus: "pending",
			toStatus: "pending",
			changed: true,
		});
		expect(result.state.tasks[0]?.note).toBe("still open because the reducer moved");
	});

	it("rejects an update with no mutable field", () => {
		const { state, id } = createOne(EMPTY_STATE, "Write tests");

		const result = applyTodo(state, { action: "update", id });

		expect(expectError(result.op)).toBe(
			"update requires at least one mutable field: subject, description, activeForm, status, note, addBlockedBy, or removeBlockedBy",
		);
		expect(result.state).toBe(state);
	});

	it("rejects an unknown id", () => {
		const state = seed(1);

		const result = applyTodo(state, { action: "update", id: 99, status: "in_progress" });

		expect(expectError(result.op)).toBe("#99 not found");
		expect(result.state).toBe(state);
	});
});

describe("status transitions", () => {
	function completed(): { state: TodoState; id: number } {
		const created = createOne(EMPTY_STATE, "Done thing");
		const result = applyTodo(created.state, { action: "update", id: created.id, status: "completed" });
		return { state: result.state, id: created.id };
	}

	it("allows completed to deleted", () => {
		const { state, id } = completed();

		const result = applyTodo(state, { action: "update", id, status: "deleted" });

		expect(result.op.kind).toBe("update");
		expect(result.state.tasks[0]?.status).toBe("deleted");
	});

	it("rejects completed back to in_progress", () => {
		const { state, id } = completed();

		const result = applyTodo(state, { action: "update", id, status: "in_progress" });

		expect(expectError(result.op)).toBe("illegal transition completed → in_progress");
		expect(result.state).toBe(state);
	});

	it("treats deleted as terminal", () => {
		const state = seed(1);
		const deleted = applyTodo(state, { action: "delete", id: 1 }).state;

		const result = applyTodo(deleted, { action: "update", id: 1, status: "pending" });

		expect(expectError(result.op)).toBe("illegal transition deleted → pending");
		expect(result.state).toBe(deleted);
	});
});

describe("delete", () => {
	it("tombstones the task and stores the note", () => {
		const state = seed(1);

		const result = applyTodo(state, { action: "delete", id: 1, note: "dropped: direction changed" });

		expect(result.op).toEqual({ kind: "delete", id: 1, subject: "Task 1" });
		expect(result.state.tasks[0]).toEqual({
			id: 1,
			subject: "Task 1",
			status: "deleted",
			note: "dropped: direction changed",
		});
		expect(changesState(result.op)).toBe(true);
	});

	it("rejects deleting an already-deleted task", () => {
		const state = seed(1);
		const deleted = applyTodo(state, { action: "delete", id: 1 }).state;

		const result = applyTodo(deleted, { action: "delete", id: 1 });

		expect(expectError(result.op)).toBe("#1 is already deleted");
		expect(result.state).toBe(deleted);
	});

	it("rejects an unknown id", () => {
		const state = seed(1);

		const result = applyTodo(state, { action: "delete", id: 7 });

		expect(expectError(result.op)).toBe("#7 not found");
		expect(result.state).toBe(state);
	});
});

describe("blockedBy invariants", () => {
	it("rejects a dangling dependency on create", () => {
		const result = applyTodo(EMPTY_STATE, { action: "create", subject: "Dependent", blockedBy: [5] });

		expect(expectError(result.op)).toBe("blockedBy: #5 not found");
		expect(result.state).toBe(EMPTY_STATE);
	});

	it("rejects a dependency on a deleted task", () => {
		const state = seed(2);
		const withDeleted = applyTodo(state, { action: "delete", id: 2 }).state;

		const result = applyTodo(withDeleted, { action: "create", subject: "Dependent", blockedBy: [2] });

		expect(expectError(result.op)).toBe("blockedBy: #2 is deleted");
		expect(result.state).toBe(withDeleted);
	});

	it("rejects self-blocking on update", () => {
		const state = seed(1);

		const result = applyTodo(state, { action: "update", id: 1, addBlockedBy: [1] });

		expect(expectError(result.op)).toBe("cannot block #1 on itself");
		expect(result.state).toBe(state);
	});

	it("rejects a cycle", () => {
		const state = seed(2);
		const blocked = applyTodo(state, { action: "update", id: 2, addBlockedBy: [1] });
		expect(blocked.op.kind).toBe("update");
		expect(blocked.state.tasks[1]?.blockedBy).toEqual([1]);

		const result = applyTodo(blocked.state, { action: "update", id: 1, addBlockedBy: [2] });

		expect(expectError(result.op)).toBe("addBlockedBy would create a cycle in the blockedBy graph");
		expect(result.state).toBe(blocked.state);
	});

	it("rejects adding a dangling or deleted dependency on update", () => {
		const state = seed(2);
		const withDeleted = applyTodo(state, { action: "delete", id: 2 }).state;

		expect(expectError(applyTodo(withDeleted, { action: "update", id: 1, addBlockedBy: [9] }).op)).toBe(
			"addBlockedBy: #9 not found",
		);
		expect(expectError(applyTodo(withDeleted, { action: "update", id: 1, addBlockedBy: [2] }).op)).toBe(
			"addBlockedBy: #2 is deleted",
		);
	});

	it("adds and removes dependencies", () => {
		const state = seed(2);
		const withDep = applyTodo(state, { action: "update", id: 1, addBlockedBy: [2] });
		expect(withDep.state.tasks[0]?.blockedBy).toEqual([2]);

		const withoutDep = applyTodo(withDep.state, { action: "update", id: 1, removeBlockedBy: [2] });

		expect(withoutDep.state.tasks[0]?.blockedBy).toBeUndefined();
		expect(withoutDep.op).toMatchObject({ kind: "update", changed: true });
	});
});

describe("reads", () => {
	it("list leaves state untouched", () => {
		const state = seed(2);

		const result = applyTodo(state, { action: "list" });

		expect(result.op).toEqual({ kind: "list" });
		expect(result.state).toBe(state);
		expect(changesState(result.op)).toBe(false);
	});

	it("list carries the status filter", () => {
		const state = seed(2);

		const result = applyTodo(state, { action: "list", status: "pending" });

		expect(result.op).toEqual({ kind: "list", statusFilter: "pending" });
		expect(result.state).toBe(state);
	});

	it("get returns the task without changing state", () => {
		const state = seed(2);

		const result = applyTodo(state, { action: "get", id: 2 });

		expect(result.op).toEqual({ kind: "get", task: { id: 2, subject: "Task 2", status: "pending" } });
		expect(result.state).toBe(state);
		expect(changesState(result.op)).toBe(false);
	});

	it("get rejects an unknown id", () => {
		const state = seed(1);

		const result = applyTodo(state, { action: "get", id: 4 });

		expect(expectError(result.op)).toBe("#4 not found");
		expect(result.state).toBe(state);
	});
});

describe("clear", () => {
	it("removes every task but keeps nextId so ids are never reused", () => {
		const state = seed(3);

		const result = applyTodo(state, { action: "clear" });

		expect(result.op).toEqual({ kind: "clear", count: 3 });
		expect(result.state).toEqual({ tasks: [], nextId: 4 });
		expect(changesState(result.op)).toBe(true);

		const recreated = applyTodo(result.state, { action: "create", subject: "After clear" });
		expect(recreated.op).toEqual({ kind: "create", taskIds: [4] });
	});
});

describe("TodoParamsSchema wire shape", () => {
	// The vendored stringEnum exists to keep the FLAT provider-compatible
	// enum shape pi-ai's StringEnum emitted ({type:"string",enum:[...]}).
	// Google's API rejects anyOf/const unions — a refactor to
	// union([lit(...)]) would silently break those providers.
	it("action and status are flat string enums, never anyOf/const unions", () => {
		const action = propertiesOf(TodoParamsSchema).action as unknown as Record<string, unknown>;
		expect(action["type"]).toBe("string");
		expect(action["enum"]).toEqual(["create", "update", "list", "get", "delete", "clear"]);
		expect(action["anyOf"]).toBeUndefined();
		// `description` is the only key beyond the flat enum's two: it is how a
		// model learns `action` may be left out, and it is no union.
		expect(Object.keys(action).sort()).toEqual(["description", "enum", "type"]);
		const status = (propertiesOf(TodoParamsSchema) as unknown as Record<string, Record<string, unknown>>)["status"];
		expect(status["type"]).toBe("string");
		expect(status["enum"]).toEqual(["pending", "in_progress", "completed", "deleted"]);
		expect(status["anyOf"]).toBeUndefined();
	});

	it("no field is required, so a call may leave action out", () => {
		// A `required` list naming `action` would reject a bare `tasks[]` call
		// before the reducer could read it as a create.
		expect((TodoParamsSchema as unknown as Record<string, unknown>)["required"]).toBeUndefined();
	});
});
