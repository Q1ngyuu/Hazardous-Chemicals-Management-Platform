"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";

export function FormSubmitButton({
  children,
  pendingText = "提交中...",
  disabled,
  ...props
}: ComponentProps<typeof Button> & {
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending || disabled}
      {...props}
    >
      {pending ? (
        <>
          <LoaderCircle className="animate-spin" />
          {pendingText}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
