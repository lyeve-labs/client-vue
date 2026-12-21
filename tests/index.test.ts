import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createApp, isReactive, type App } from "vue";
import {
  CmsPlugin,
  useQuery,
  useMutation,
  type VueCmsConfig,
} from "../src/index.js";

function installPlugin(config: VueCmsConfig = {}): App {
  const app = createApp({ template: "<div></div>" });
  app.use(CmsPlugin, config);
  return app;
}

describe("CmsPlugin", () => {
  it("installs without error", () => {
    const app = createApp({ template: "<div></div>" });
    expect(() =>
      app.use(CmsPlugin, { baseUrl: "http://localhost:3001" }),
    ).not.toThrow();
  });

  it("install is a function", () => {
    expect(typeof CmsPlugin.install).toBe("function");
  });
});

describe("useQuery", () => {
  let app: App;

  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (_url: string, _init?: RequestInit) =>
          new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    app = installPlugin({ baseUrl: "http://localhost:3001" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns data, error, loading, refetch shape", () => {
    app.runWithContext(() => {
      const state = useQuery((c) => c.get("/test"));
      expect(state).toHaveProperty("data");
      expect(state).toHaveProperty("error");
      expect(state).toHaveProperty("loading");
      expect(state).toHaveProperty("refetch");
      expect(typeof state.refetch).toBe("function");
    });
  });

  it("starts loading", () => {
    app.runWithContext(() => {
      const state = useQuery((c) => c.get("/test"));
      expect(state.loading.value).toBe(true);
    });
  });

  it("throws error when CmsPlugin is not installed", () => {
    expect(() => useQuery((c) => c.get("/test"))).toThrow(
      "CmsPlugin must be installed via app.use(CmsPlugin, config)",
    );
  });
});

describe("useMutation", () => {
  let app: App;

  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse((init as RequestInit).body as string);
        return new Response(JSON.stringify({ id: "new-1", ...body }), {
          status: 201,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    app = installPlugin({ baseUrl: "http://localhost:3001" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns a mutate function and loading ref", () => {
    app.runWithContext(() => {
      const [mutate, { loading }] = useMutation((c, v: { name: string }) =>
        c.post("/items", v),
      );
      expect(typeof mutate).toBe("function");
      expect(loading).toHaveProperty("value");
      expect(loading.value).toBe(false);
    });
  });

  it("mutate calls the endpoint and returns result", async () => {
    app.runWithContext(async () => {
      const [mutate, { loading }] = useMutation((c, v: { name: string }) =>
        c.post<{ id: string }>("/items", v),
      );
      const result = await mutate({ name: "test" });
      expect(result).toEqual({ id: "new-1", name: "test" });
    });
  });

  it("sets loading to true during mutation", async () => {
    app.runWithContext(async () => {
      const [mutate, { loading }] = useMutation((c, v: { name: string }) =>
        c.post("/items", v),
      );
      const promise = mutate({ name: "test" });
      // loading should be true while mutation is in flight
      expect(loading.value).toBe(true);
      await promise;
      expect(loading.value).toBe(false);
    });
  });
});

describe("response state", () => {
  let app: App;

  beforeEach(() => {
    app = installPlugin();
  });

  function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
  }

  const tick = () => new Promise((r) => setTimeout(r, 0));

  it("keeps the newer answer when a refetch's first answer arrives last", async () => {
    const answers = [deferred<string>(), deferred<string>()];
    let call = 0;
    const state = app.runWithContext(() =>
      useQuery(() => answers[call++].promise),
    );
    state.refetch();

    answers[1].resolve("second");
    await tick();
    expect(state.data.value).toBe("second");
    expect(state.loading.value).toBe(false);

    answers[0].resolve("first");
    await tick();
    expect(state.data.value).toBe("second");
    expect(state.loading.value).toBe(false);
  });

  it("drops an older fetch's late failure", async () => {
    let call = 0;
    let rejectFirst!: (e: Error) => void;
    const state = app.runWithContext(() =>
      useQuery(() =>
        call++ === 0
          ? new Promise<string>((_r, reject) => (rejectFirst = reject))
          : Promise.resolve("second"),
      ),
    );
    state.refetch();
    await tick();

    rejectFirst(new Error("late"));
    await tick();

    expect(state.data.value).toBe("second");
    expect(state.error.value).toBeNull();
  });

  it("hands back the answer itself, not a reactive proxy of it", async () => {
    const answer = { items: [{ id: "1", tags: ["a"] }] };
    const state = app.runWithContext(() =>
      useQuery(() => Promise.resolve(answer)),
    );
    await tick();

    expect(state.data.value).toBe(answer);
    expect(isReactive(state.data.value)).toBe(false);
    expect(isReactive(state.data.value!.items[0])).toBe(false);
  });

  it("hands back a mutation's answer itself, not a reactive proxy of it", async () => {
    const answer = { item: { id: "1", tags: ["a"] } };
    const [mutate, state] = app.runWithContext(() =>
      useMutation(() => Promise.resolve(answer)),
    );

    await mutate(undefined);

    expect(state.data.value).toBe(answer);
    expect(isReactive(state.data.value)).toBe(false);
    expect(isReactive(state.data.value!.item)).toBe(false);
  });
});
