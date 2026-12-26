/**
 * The todo extension's shared (operator) settings schema (settings
 * rework): `reminderRounds` is the whole surface. The declared checked
 * read applies the default and repairs malformed stored values to it —
 * the old inline parser's positive-integer-else-6 rule, now the schema's.
 */
import { int, obj } from "@earendil-works/pi-schema";
/**
 * Widen a TypeBox schema to the host's structural JSON-Schema contract
 * (`SettingsJsonSchema = Readonly<Record<string, unknown>>`): TypeBox's
 * TObject carries no string index signature, but every schema it builds
 * IS a plain JSON object. The `Static` type stays on the original.
 */
/**
 * Widen a pi-schema schema to the host's structural JSON-Schema contract
 * (`SettingsJsonSchema = Readonly<Record<string, unknown>>`).
 *
 * The annotation is load-bearing for DECLARATION EMIT as well as for the host
 * contract: pi-schema brands its schemas with a private `STATIC` symbol, which
 * `tsc --declaration` cannot name in an exported const (TS4023). Naming the
 * type here gives the emitted .d.ts something it can write.
 */
function asJsonSchema(schema) {
    return schema;
}
export const TODO_SETTINGS_SCHEMA = (obj({
    reminderRounds: int({
        title: "Reminder cadence",
        minimum: 1,
        default: 6,
        description: "Work rounds between mid-run reminders to account for open todo items.",
        "x-sigrun-apply": "live",
    }),
}, { open: true }));
