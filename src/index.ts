import { createClient, type HttpClient } from "@lyeve-labs/client";
import {
  ref,
  shallowRef,
  inject,
  type InjectionKey,
  type Ref,
  type App,
} from "vue";

// Plugin

export interface VueCmsConfig {
  baseUrl?: string;
  getHeaders?: () => Record<string, string>;
}

const LYEVE_KEY: InjectionKey<HttpClient> = Symbol("lyeve-client");

/** Vue plugin that provides an HttpClient via app-level dependency injection. */
export const CmsPlugin = {
  install(app: App, config: VueCmsConfig) {
    const base = config.baseUrl ?? "";
    const client = createClient((url, init) => {
      const fullUrl = typeof url === "string" ? `${base}${url}` : url;
      return fetch(fullUrl, {
        ...init,
        headers: { ...init?.headers, ...config.getHeaders?.() },
      });
    });
    app.provide(LYEVE_KEY, client);
  },
};

function useClient(): HttpClient {
  const client = inject(LYEVE_KEY);
  if (!client)
    throw new Error(
      "CmsPlugin must be installed via app.use(CmsPlugin, config)",
    );
  return client;
}

// Composables

export interface AsyncState<T> {
  data: Ref<T | null>;
  error: Ref<Error | null>;
  loading: Ref<boolean>;
  refetch: () => void;
}

/**
 * Reactive query that fires immediately on mount and exposes loading/data/error state.
 * Re-fetch by calling the returned `refetch` function.
 *
 * `data` is a shallow ref, replaced on each answer, so a long list costs no
 * proxy per row and a change made inside it does not update the view. Only
 * the newest fetch sets the state, so an older answer that arrives late is
 * dropped.
 */
export function useQuery<T>(
  fetcher: (client: HttpClient) => Promise<T>,
): AsyncState<T> {
  const client = useClient();
  const data = shallowRef<T | null>(null);
  const error = ref<Error | null>(null);
  const loading = ref(true);
  let latest = 0;

  async function run() {
    const call = ++latest;
    loading.value = true;
    try {
      const result = await fetcher(client);
      if (call !== latest) return;
      data.value = result;
      error.value = null;
    } catch (e) {
      if (call !== latest) return;
      error.value = e as Error;
    } finally {
      if (call === latest) loading.value = false;
    }
  }

  run();

  return { data, error, loading, refetch: run };
}

/**
 * Returns a mutate function and a reactive state object tracking the latest invocation.
 * The mutate function throws on failure so callers can catch and handle errors inline.
 *
 * `data` is a shallow ref, replaced on each answer.
 */
export function useMutation<T, V>(
  mutator: (client: HttpClient, vars: V) => Promise<T>,
): [
  (vars: V) => Promise<T>,
  { data: Ref<T | null>; error: Ref<Error | null>; loading: Ref<boolean> },
] {
  const client = useClient();
  const data = shallowRef<T | null>(null);
  const error = ref<Error | null>(null);
  const loading = ref(false);

  async function run(vars: V): Promise<T> {
    loading.value = true;
    error.value = null;
    try {
      const result = await mutator(client, vars);
      data.value = result;
      return result;
    } catch (e) {
      error.value = e as Error;
      throw e;
    } finally {
      loading.value = false;
    }
  }

  return [run, { data, error, loading }];
}
