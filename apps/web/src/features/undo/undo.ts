import { api } from "@/api/client";
import { asProblem } from "@/api/problem";

// "failed" includes no answer. Sending the same token again is safe.
export type UndoOutcome = "undone" | "unavailable" | "failed";

export async function sendUndo(token: string): Promise<UndoOutcome> {
  try {
    const { error, response } = await api.POST("/undo", { body: { token } });
    if (response.ok) return "undone";
    return asProblem(error).code === "UNDO_UNAVAILABLE"
      ? "unavailable"
      : "failed";
  } catch {
    return "failed";
  }
}
