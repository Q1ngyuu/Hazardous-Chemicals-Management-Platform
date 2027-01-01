"use client";

import { useActionState } from "react";

import {
  processApprovalAction,
  type ApprovalActionState,
} from "@/actions/requisitions";
import { ConfirmActionButton } from "@/components/shared/confirm-action-button";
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
    <form
      id={`approval-form-${requisitionId}`}
      action={formAction}
      className="mt-4 space-y-2"
    >
      <input type="hidden" name="requisitionId" value={requisitionId} />
      <div className="flex flex-wrap items-start gap-2">
        <Textarea
          name="comment"
          rows={1}
          placeholder="审批意见（批准可选，驳回必填）"
          className="min-h-8 w-full sm:w-96"
        />
        <ConfirmActionButton
          formId={`approval-form-${requisitionId}`}
          name="action"
          value="APPROVE"
          label="通过"
          title="确认通过该领用申请？"
          description="通过后将进入下一审批节点；若当前为最后一步，申请将进入待领用状态。"
          confirmLabel="确认通过"
          variant="default"
          confirmVariant="default"
          disabled={pending}
        />
        <ConfirmActionButton
          formId={`approval-form-${requisitionId}`}
          name="action"
          value="REJECT"
          label="驳回"
          title="确认驳回该领用申请？"
          description="驳回后申请流程终止，请确认审批意见已填写完整。"
          confirmLabel="确认驳回"
          variant="destructive"
          confirmVariant="destructive"
          disabled={pending}
        />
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
