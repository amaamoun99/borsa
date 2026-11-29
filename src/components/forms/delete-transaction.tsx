"use client";

import { useActionState } from "react";
import { deleteTransaction, type FormState } from "@/app/actions/data";
import { Button } from "@/components/ui";

/** Delete with the same balance checks as saving; shows why when it isn't allowed. */
export function DeleteTransaction({ id }: { id: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteTransaction, undefined);
  return (
    <form
      action={action}
      className="mt-4 space-y-2"
      onSubmit={(e) => {
        if (!confirm("Delete this transaction? This can't be undone.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      {state?.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-down">{state.error}</p>}
      <Button variant="danger" type="submit" className="w-full sm:w-auto" disabled={pending}>
        {pending ? "Deleting…" : "Delete transaction"}
      </Button>
    </form>
  );
}
