"use client";

import type { ComponentProps, ReactNode } from "react";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ButtonVariant = ComponentProps<typeof Button>["variant"];
type ButtonSize = ComponentProps<typeof Button>["size"];

export function ConfirmActionButton({
  formId,
  label,
  title,
  description,
  confirmLabel = "确认",
  cancelLabel = "取消",
  name,
  value,
  variant = "destructive",
  size = "sm",
  confirmVariant,
  icon,
  disabled,
}: {
  formId: string;
  label: string;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  name?: string;
  value?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  confirmVariant?: ButtonVariant;
  icon?: ReactNode;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {icon}
        {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setSubmitting(false);
          }
          setOpen(nextOpen);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setOpen(false)}
            >
              {cancelLabel}
            </Button>
            <Button
              type="submit"
              form={formId}
              name={name}
              value={value}
              variant={confirmVariant ?? variant}
              disabled={submitting}
              onClick={(event) => {
                event.preventDefault();
                const form = document.getElementById(
                  formId,
                ) as HTMLFormElement | null;
                if (!form) {
                  return;
                }
                setSubmitting(true);
                form.requestSubmit(event.currentTarget);
                setOpen(false);
              }}
            >
              {submitting ? (
                <>
                  <LoaderCircle className="animate-spin" />
                  处理中...
                </>
              ) : (
                confirmLabel
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
