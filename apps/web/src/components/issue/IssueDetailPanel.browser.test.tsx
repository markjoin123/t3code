import { RegistryContext } from "@effect/atom-react";
import {
  EnvironmentId,
  IssueTrackerKind,
  ProjectId,
  ThreadId,
  type IssueDetail,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import { Atom, AtomRegistry } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { act, render } from "../../../test/render";

const ISSUE_URL = "https://github.com/owner/repo/issues/7";

const state = vi.hoisted(() => ({
  openLink: vi.fn(async () => undefined),
  threadRef: null as ScopedThreadRef | null,
  detail: null as IssueDetail | null,
}));

vi.mock(import("~/browser/useOpenLink"), () => ({
  useOpenLink: ((threadRef: ScopedThreadRef | null | undefined) => {
    state.threadRef = threadRef ?? null;
    return state.openLink;
  }) as never,
}));
vi.mock(import("~/state/entities"), async (original) => ({
  ...(await original()),
  useProjects: () => [],
}));
vi.mock(import("~/state/query"), async (original) => ({
  ...(await original()),
  useEnvironmentQuery: (() => ({
    data: state.detail,
    error: null,
    isPending: false,
    refresh: () => undefined,
  })) as never,
}));
vi.mock(import("~/state/issues"), async (original) => {
  const actual = await original();
  const canWrite = Atom.make(false);
  return {
    ...actual,
    issueEnvironment: {
      ...actual.issueEnvironment,
      comment: {
        ...actual.issueEnvironment.comment,
        permissionAtom: () => canWrite,
      },
    },
  };
});
vi.mock(import("@t3tools/client-runtime/state/issues"), async (original) => ({
  ...(await original()),
  createIssueCommentPager: () => ({
    view: Atom.make({
      comments: [],
      nextCursor: null,
      loadingOlder: false,
      canLoadOlder: false,
    }),
    refresh: async () => undefined,
    loadOlder: async () => undefined,
  }),
}));
vi.mock(import("./IssueThreadLinks"), () => ({
  IssueThreadLinks: (() => null) as never,
}));
vi.mock(import("../pullRequest/PullRequestMarkdown"), () => ({
  PullRequestMarkdown: (() => null) as never,
}));

import { IssueDetailPanel } from "./IssueDetailPanel";

const environmentId = EnvironmentId.make("env-1");
const threadRef: ScopedThreadRef = {
  environmentId,
  threadId: ThreadId.make("thread-1"),
};
const detail = {
  tracker: IssueTrackerKind.make("github"),
  host: "github.com",
  scope: "owner/repo",
  key: "7",
  displayKey: "#7",
  title: "Issue number opens in the system browser",
  url: ISSUE_URL,
  author: { login: "octocat", name: null, avatarUrl: null },
  state: { category: "open", name: "Open" },
  createdAt: "2026-11-25T00:00:00.000Z",
  updatedAt: "2026-11-25T00:00:00.000Z",
  closedAt: null,
  assignees: [],
  labels: [],
  commentCount: 0,
  projectId: ProjectId.make("project-1"),
  projectTitle: "repo",
  writable: false,
  capabilities: {
    create: false,
    edit: false,
    comment: false,
    labels: false,
    assignees: false,
    reactions: false,
    templates: false,
    linkedPullRequests: false,
    events: false,
    search: false,
  },
  viewerPermissions: {
    setState: false,
    comment: false,
    edit: false,
    labels: false,
    assignees: false,
  },
  states: [],
  viewer: null,
  body: "",
  comments: [],
  commentsCursor: null,
  events: [],
  linkedPullRequests: [],
} satisfies IssueDetail;
state.detail = detail;

function setup() {
  state.openLink.mockReset().mockResolvedValue(undefined);
  state.threadRef = null;
}

it("opens the issue number through the thread link opener", async () => {
  setup();
  const registry = AtomRegistry.make();
  try {
    await using screen = await render(
      <RegistryContext value={registry}>
        <IssueDetailPanel
          environmentId={environmentId}
          reference={{
            projectId: detail.projectId,
            tracker: detail.tracker,
            host: detail.host,
            scope: detail.scope,
            key: detail.key,
          }}
          threadRef={threadRef}
        />
      </RegistryContext>,
    );

    const number = screen.getByRole("button", { name: "Open #7 on GitHub" });
    expect(number.element().tagName).toBe("BUTTON");
    expect(screen.container.querySelector(`a[href="${ISSUE_URL}"]`)).toBeNull();
    expect(state.threadRef).toBe(threadRef);

    await userEvent.click(number);
    expect(state.openLink).toHaveBeenCalledTimes(1);
    expect(state.openLink).toHaveBeenCalledWith(
      ISSUE_URL,
      expect.objectContaining({
        event: expect.objectContaining({ button: 0, metaKey: false, ctrlKey: false }),
      }),
    );

    state.openLink.mockClear();
    await act(() => {
      number
        .element()
        .dispatchEvent(new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }));
    });
    expect(state.openLink).toHaveBeenCalledTimes(1);
    expect(state.openLink).toHaveBeenCalledWith(
      ISSUE_URL,
      expect.objectContaining({ event: expect.objectContaining({ button: 1 }) }),
    );
  } finally {
    registry.dispose();
  }
});
