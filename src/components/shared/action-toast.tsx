"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

export function ActionToast({
  tone,
  message,
}: {
  tone: "success" | "error";
  message: string;
}) {
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) {
      return;
    }
    fired.current = true;
    if (tone === "success") {
      toast.success(message);
    } else {
      toast.error(message);
    }
  }, [tone, message]);

  return null;
}
