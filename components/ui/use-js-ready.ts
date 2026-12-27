"use client";

import { useEffect, useState } from "react";

export function useJsReady(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  return ready;
}
