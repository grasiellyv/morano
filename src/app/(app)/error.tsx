"use client";

import Link from "next/link";
import { useEffect } from "react";

import { ErrorState } from "@/components/feedback/error-state";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorState
      digest={error.digest}
      onRetry={retry}
      secondary={
        <Button asChild variant="outline">
          <Link href="/inicio">Ir para início</Link>
        </Button>
      }
    />
  );
}
