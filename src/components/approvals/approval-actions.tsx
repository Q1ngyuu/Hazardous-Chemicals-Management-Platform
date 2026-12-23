"use client";

import { useActionState } from "react";

import {
  processApprovalAction,
  type ApprovalActionState,
} from "@/actions/requisitions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const initialState: ApprovalActionState = { error: null };

export function ApprovalActions({
  requisitionId,
}: {
  requisitionId: string;
}) {
  const [state, formAction, pending] = useActionState(
    processApprovalAction,
    initialState,
  );

  return (
    <form action={formAction} className="mt-4 space-y-2">
      <input type="hidden" name="requisitionId" value={requisitionId} />
      <div className="flex flex-wrap items-start gap-2">
        <Textarea
          name="comment"
          rows={1}
          placeholder="审批意见（批准可选，驳回必填）"
          className="min-h-8 w-full sm:w-96"
        />
        <Button
          type="submit"
          name="action"
          value="APPROVE"
          size="sm"
          disabled={pending}
        >
          通过
        </Button>
        <Button
          type="submit"
          name="action"
          value="REJECT"
          size="sm"
          variant="destructive"
          disabled={pending}
        >
          驳回
        </Button>
      </div>
      {state.error ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
