import { INVITE_ROLES, type InviteRole } from "./workspace";

export type RoleMenuState = {
  open: boolean;
  activeIndex: number;
  filter: string;
  options: InviteRole[];
};

export type RoleMenuAction =
  | { type: "open" }
  | { type: "close" }
  | { type: "filter"; q: string }
  | { type: "move"; delta: number }
  | { type: "home" }
  | { type: "end" }
  | { type: "setIndex"; index: number };

export function filterRoles(q: string, options: readonly InviteRole[] = INVITE_ROLES): InviteRole[] {
  const s = q.trim().toLowerCase();
  if (!s) return [...options];
  return options.filter((r) => r.startsWith(s) || r.includes(s));
}

export function roleMenuReducer(state: RoleMenuState, action: RoleMenuAction): RoleMenuState {
  switch (action.type) {
    case "open":
      return { ...state, open: true, activeIndex: 0, filter: "", options: filterRoles("") };
    case "close":
      return { ...state, open: false, filter: "", options: filterRoles("") };
    case "filter": {
      const options = filterRoles(action.q);
      return { ...state, filter: action.q, options, activeIndex: 0, open: true };
    }
    case "move": {
      if (!state.options.length) return state;
      const n = state.options.length;
      const next = (state.activeIndex + action.delta + n * 10) % n;
      return { ...state, activeIndex: next };
    }
    case "home":
      return { ...state, activeIndex: 0 };
    case "end":
      return { ...state, activeIndex: Math.max(0, state.options.length - 1) };
    case "setIndex":
      return { ...state, activeIndex: action.index };
    default:
      return state;
  }
}

export const initialRoleMenu = (): RoleMenuState => ({
  open: false,
  activeIndex: 0,
  filter: "",
  options: [...INVITE_ROLES],
});
