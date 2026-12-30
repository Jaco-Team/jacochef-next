import { HttpResponse, http } from "msw";
import { beforeEach, expect, test, vi } from "vitest";
import { api_laravel } from "@/src/api_new";
import { server } from "../../network";

let navigations;

beforeEach(() => {
  navigations = [];
  const storage = {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  };
  const browser = { localStorage: storage };
  // Capture the actual client's navigation request without opening a browser.
  Object.defineProperty(browser, "location", {
    get: () => new URL("http://chef.test/"),
    set: (value) => navigations.push(value),
  });
  vi.stubGlobal("window", browser);
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("document", { cookie: "" });
});

test.each([
  ["get_all", {}],
  ["get_one", { point_id: 17, city_id: 4 }],
])(
  "CAF-06: %s redirects an unauthenticated read to /auth without retrying",
  async (method, payload) => {
    const requests = [];
    const csrfRequests = [];
    server.use(
      http.get("http://chef.test/sanctum/csrf-cookie", ({ request }) => {
        csrfRequests.push(request.method);
        document.cookie = "XSRF-TOKEN=fixture-csrf";
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`http://chef.test/api/cafe_edit/${method}`, async ({ request }) => {
        requests.push({
          method: request.method,
          body: Object.fromEntries(new URLSearchParams(await request.text())),
        });
        return HttpResponse.json({ message: "Unauthenticated." }, { status: 401 });
      }),
    );

    const result = await api_laravel("cafe_edit", method, payload);

    expect(requests).toEqual([
      {
        method: "POST",
        body: {
          method,
          module: "cafe_edit",
          version: "2",
          data: JSON.stringify(payload),
        },
      },
    ]);
    expect(csrfRequests).toEqual(["GET"]);
    expect(result).toBeUndefined();
    expect(navigations).toEqual(["/auth"]);
  },
);
