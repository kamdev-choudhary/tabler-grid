import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ComponentType } from "react";

/** Each Astro island is its own React root, so each demo brings its own QueryClient. */
export function withQuery<P extends object>(Demo: ComponentType<P>) {
  return function WithQuery(props: P) {
    const [client] = useState(() => new QueryClient());
    return (
      <QueryClientProvider client={client}>
        <Demo {...props} />
      </QueryClientProvider>
    );
  };
}
