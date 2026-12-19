"use client";
import { isVisibleDeliveryTask } from "@/lib/domain/delivery/selectors";
import { isTaskClosed } from "@/lib/domain/delivery/schema";
import dynamic from "next/dynamic";
import { SessionBoundary } from "./session-boundary";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  ClipboardCheck,
  BarChart3,
  CalendarClock,
  CalendarDays,
  BookOpen,
  Lightbulb,
  CreditCard,
  FolderKanban,
  ListTodo,
  Users,
  Wallet,
  TrendingUp,
  Bell,
  History,
  Settings,
  Search,
  Plus,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Target,
  Eye,
  EyeOff,
  RefreshCcw,
  Cloud,
  HardDrive,
  LogOut,
  ArrowRight,
  Check,
  AlertCircle,
  Command as CommandIcon,
} from "lucide-react";
import { WorkspaceProvider, useWorkspace } from "./workspace-provider";
import { Badge, Brand, Button, IconButton, Skeleton } from "./ui";
import { EntityDetails, GlobalSearch } from "./details";
import Overview from "./views/overview";
import type { View, ModalState, ViewProps } from "./types";
import { getAlerts, isActiveProject } from "@/lib/domain/selectors";
import { todayDate } from "@/lib/domain/dates";
import type { SessionPolicy } from "@/lib/domain/security";
import {
  NotificationProvider,
  useNotifications,
} from "./notification-provider";
import { ProfileAvatar } from "./profile-avatar";

const Meetings = dynamic(() => import("./views/meetings"), {
  loading: Skeleton,
});
const Goals = dynamic(() => import("./views/goals"), { loading: Skeleton });
const Week = dynamic(() => import("./views/week"), { loading: Skeleton });
const MeetingEditor = dynamic(() => import("./meeting-editor"), { ssr: false });
const ProjectMediaDialog = dynamic(() => import("./project-media"), {
  ssr: false,
});
const GoogleResults = dynamic(() => import("./views/google-results"), {
  loading: Skeleton,
});
const Notifications = dynamic(() => import("./views/notifications"), {
  loading: Skeleton,
});
const Ideas = dynamic(() => import("./views/ideas"), { loading: Skeleton });
const Methodologies = dynamic(() => import("./views/methodologies"), {
  loading: Skeleton,
});
const Collections = dynamic(() => import("./views/collections"), {
  loading: Skeleton,
});
const IdeaEditor = dynamic(() => import("./idea-editor"), { ssr: false });
const Projects = dynamic(() => import("./views/projects"), {
  loading: Skeleton,
});
const Tasks = dynamic(() => import("./views/tasks"), { loading: Skeleton });
const Clients = dynamic(() => import("./views/clients"), { loading: Skeleton });
const Finance = dynamic(() => import("./views/finance"), { loading: Skeleton });
const Commercial = dynamic(() => import("./views/commercial"), {
  loading: Skeleton,
});
const Alerts = dynamic(() => import("./views/alerts"), { loading: Skeleton });
const HistoryView = dynamic(() => import("./views/history"), {
  loading: Skeleton,
});
const SettingsView = dynamic(() => import("./views/settings"), {
  loading: Skeleton,
});
const EntityModal = dynamic(() => import("./entity-modal"), { ssr: false });
const Deliveries = dynamic(() => import("./views/deliveries"), {
  loading: Skeleton,
});
const DeliveryProject = dynamic(() => import("./delivery/project"), {
  ssr: false,
});
const DeliveryEditor = dynamic(() => import("./delivery/editors"), {
  ssr: false,
});
const navigation = [
  { id: "overview", label: "Visão geral", icon: LayoutDashboard },
  { id: "week", label: "Semana", icon: CalendarDays },
  { id: "goals", label: "Metas", icon: Target },
  { id: "deliveries", label: "Entregas", icon: ClipboardCheck },
  { id: "projects", label: "Projetos", icon: FolderKanban },
  { id: "tasks", label: "Tarefas", icon: ListTodo },
  { id: "clients", label: "Clientes", icon: Users },
  { id: "results", label: "Resultados", icon: BarChart3 },
  { id: "finance", label: "Financeiro", icon: Wallet },
  { id: "collections", label: "Cobranças", icon: CreditCard },
  { id: "meetings", label: "Reuniões", icon: CalendarClock },
  { id: "notifications", label: "Notificações", icon: Bell },
  { id: "ideas", label: "Ideias", icon: Lightbulb },
  { id: "methodologies", label: "Metodologias", icon: BookOpen },
  { id: "commercial", label: "Comercial", icon: TrendingUp },
  { id: "alerts", label: "Alertas", icon: Bell },
  { id: "history", label: "Histórico", icon: History },
] as const;
const validViews = new Set([...navigation.map((item) => item.id), "settings"]);

function Shell({ initialView = "overview" }: { initialView?: View }) {
  const {
    state,
    loading,
    saving,
    error,
    mode,
    lastSync,
    reload,
    notice,
    noticeKind,
    dismissNotice,
  } = useWorkspace();
  const { feed: notificationFeed } = useNotifications();
  const [view, setView] = useState<View>(
    validViews.has(initialView) ? initialView : "overview",
  );
  const [modal, setModal] = useState<ModalState | null>(null);
  const mediaProject =
    modal?.kind === "projectMedia"
      ? state.projects.find((project) => project.id === modal.id)
      : undefined;
  const [mobile, setMobile] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [hiddenValues, setHiddenValues] = useState(false);
  const [today, setToday] = useState(todayDate);
  const [month, setMonth] = useState(() => todayDate().slice(0, 7));
  const navigate = useCallback((next: View) => {
    setView(next);
    setMobile(false);
    window.history.pushState(null, "", `?view=${next}`);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  const open = useCallback(
    (value: ModalState) => {
      if (
        value.kind === "task" &&
        value.id &&
        state.deliveryItems.some((item) => item.id === value.id)
      )
        setModal({ kind: "deliveryTask", id: value.id });
      else setModal(value);
    },
    [state.deliveryItems],
  );
  useEffect(() => {
    const onBack = () => {
      const next = new URLSearchParams(window.location.search).get("view");
      setView(next && validViews.has(next) ? (next as View) : "overview");
    };
    window.addEventListener("popstate", onBack);
    const interval = window.setInterval(() => setToday(todayDate()), 60000);
    const keyboard = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setModal({ kind: "search" });
      }
    };
    window.addEventListener("keydown", keyboard);
    try {
      setHiddenValues(window.localStorage.getItem("pomar-hide-values") === "1");
    } catch {}
    try {
      setSidebarCollapsed(
        window.localStorage.getItem("pomar-sidebar-collapsed-v1") === "1",
      );
    } catch {}
    return () => {
      window.removeEventListener("popstate", onBack);
      window.removeEventListener("keydown", keyboard);
      window.clearInterval(interval);
    };
  }, []);
  const alertCount = useMemo(
    () => getAlerts(state, today).length,
    [state, today],
  );
  const counts: Partial<Record<View, number>> = {
    projects: state.projects.filter(isActiveProject).length,
    tasks: state.tasks.filter(
      (item) => !isTaskClosed(item) && isVisibleDeliveryTask(state, item),
    ).length,
    alerts: alertCount,
    notifications: notificationFeed.unread,
  };
  const title =
    view === "settings"
      ? "Preferências"
      : (navigation.find((item) => item.id === view)?.label ?? "Visão geral");
  const viewProps: ViewProps = {
    open,
    navigate,
    hiddenValues,
    today,
    month,
    setMonth,
  };
  const privacy = () =>
    setHiddenValues((value) => {
      try {
        window.localStorage.setItem("pomar-hide-values", value ? "0" : "1");
      } catch {}
      return !value;
    });
  const toggleSidebar = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    try {
      window.localStorage.setItem(
        "pomar-sidebar-collapsed-v1",
        next ? "1" : "0",
      );
    } catch {}
  };
  return (
    <div
      className={`application ${sidebarCollapsed ? "application-sidebar-collapsed" : ""}`}
    >
      <a className="skip-link" href="#main-content">
        Ir para o conteúdo
      </a>
      {mobile && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Fechar menu"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        id="workspace-sidebar"
        className={`sidebar ${mobile ? "sidebar-open" : ""}`}
      >
        <div className="sidebar-brand">
          <Brand />
          <IconButton
            label="Fechar menu"
            className="mobile-only"
            onClick={() => setMobile(false)}
          >
            <X size={20} />
          </IconButton>
        </div>
        <nav className="main-navigation" aria-label="Navegação principal">
          {navigation.map((item) => {
            const Icon = item.icon;
            const count = counts[item.id];
            return (
              <button
                type="button"
                key={item.id}
                aria-current={view === item.id ? "page" : undefined}
                className={view === item.id ? "active" : ""}
                onClick={() => navigate(item.id)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
                {count !== undefined && count > 0 && <small>{count}</small>}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="focus-rule">
            <div>
              <Target size={17} />
              <span>REGRA DO FOCO</span>
            </div>
            <p>
              Concluir o que vence, protege receita ou destrava outra entrega.
            </p>
          </div>
          <button
            type="button"
            className={`settings-navigation ${view === "settings" ? "active" : ""}`}
            onClick={() => navigate("settings")}
          >
            <Settings size={18} />
            <span>Preferências</span>
          </button>
          <div className="sidebar-profile">
            <button
              type="button"
              className="profile-open"
              aria-label="Editar imagem de perfil"
              onClick={() => navigate("settings")}
            >
              <ProfileAvatar />
            </button>
            <div>
              <strong>{state.settings.displayName}</strong>
              <span>Proprietário · {state.settings.businessName}</span>
            </div>
            {mode === "cloud" && (
              <form action="/auth/logout" method="post">
                <IconButton label="Sair do sistema" type="submit">
                  <LogOut size={17} />
                </IconButton>
              </form>
            )}
          </div>
        </div>
      </aside>
      <div className="application-body">
        <header className="app-header">
          <div className="header-title">
            <IconButton
              label={
                sidebarCollapsed
                  ? "Expandir menu lateral"
                  : "Recolher menu lateral"
              }
              className="desktop-menu-toggle"
              aria-controls="workspace-sidebar"
              aria-expanded={!sidebarCollapsed}
              onClick={toggleSidebar}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen size={20} />
              ) : (
                <PanelLeftClose size={20} />
              )}
            </IconButton>
            <IconButton
              label="Abrir menu"
              className="mobile-only"
              aria-controls="workspace-sidebar"
              aria-expanded={mobile}
              onClick={() => setMobile(true)}
            >
              <Menu size={21} />
            </IconButton>
            <div>
              <span>Seu centro de operação</span>
              <h1>{title}</h1>
            </div>
          </div>
          <div className="header-actions">
            <IconButton
              label="Registrar ideia"
              onClick={() => open({ kind: "idea" })}
            >
              <Lightbulb size={18} />
            </IconButton>
            <button
              type="button"
              className="global-search-trigger"
              onClick={() => setModal({ kind: "search" })}
            >
              <Search size={17} />
              <span>Buscar na operação</span>
              <kbd>⌘ K</kbd>
            </button>
            <IconButton
              label={
                hiddenValues
                  ? "Mostrar valores financeiros"
                  : "Ocultar valores financeiros"
              }
              onClick={privacy}
            >
              {hiddenValues ? <EyeOff size={18} /> : <Eye size={18} />}
            </IconButton>
            <button
              type="button"
              className="header-notification"
              aria-label={`Abrir notificações: ${notificationFeed.unread} não lidas`}
              onClick={() => navigate("notifications")}
            >
              <Bell size={18} />
              {notificationFeed.unread > 0 && <span />}
            </button>
            {view !== "goals" && (
              <Button
                variant="primary"
                disabled={loading || saving || !!error}
                onClick={() =>
                  open({
                    kind:
                      view === "clients"
                        ? "client"
                        : view === "tasks"
                          ? "task"
                          : view === "commercial"
                            ? "opportunity"
                            : "project",
                  })
                }
              >
                <Plus size={17} />
                <span>
                  {view === "clients"
                    ? "Novo cliente"
                    : view === "tasks"
                      ? "Nova tarefa"
                      : view === "commercial"
                        ? "Oportunidade"
                        : "Novo projeto"}
                </span>
              </Button>
            )}
          </div>
        </header>
        <main id="main-content" className="main-content">
          <div className="workspace-status">
            <span
              className={`connection-badge ${mode === "local" ? "connection-local" : ""}`}
            >
              {mode === "cloud" ? <Cloud size={13} /> : <HardDrive size={13} />}{" "}
              {mode === "cloud"
                ? "Supabase conectado"
                : "Local · neste navegador"}
            </span>
            <span>
              {saving
                ? "Salvando..."
                : loading
                  ? "Carregando seus registros..."
                  : mode === "local"
                    ? "Exporte backups em Preferências para preservar seu trabalho."
                    : lastSync
                      ? "Registros atualizados nesta sessão."
                      : ""}
            </span>
            <IconButton
              label="Atualizar registros"
              disabled={loading || saving}
              onClick={() => void reload()}
            >
              <RefreshCcw size={14} />
            </IconButton>
          </div>
          {error && (
            <div className="error-banner" role="alert">
              <AlertCircle size={20} />
              <div>
                <strong>Não foi possível carregar os registros.</strong>
                <p>{error}</p>
              </div>
              <Button onClick={() => void reload()}>Tentar novamente</Button>
            </div>
          )}
          {loading ? (
            <Skeleton />
          ) : error ? (
            <div className="error-empty">
              <p>
                A operação ficará disponível quando o carregamento for
                concluído. Nenhum registro foi substituído por dados de exemplo.
              </p>
            </div>
          ) : (
            <>
              {view === "collections" && <Collections {...viewProps} />}
              {view === "results" && <GoogleResults {...viewProps} />}
              {view === "meetings" && <Meetings {...viewProps} />}
              {view === "week" && <Week {...viewProps} />}
              {view === "goals" && (
                <Goals today={today} hiddenValues={hiddenValues} />
              )}
              {view === "deliveries" && <Deliveries {...viewProps} />}
              {view === "notifications" && <Notifications {...viewProps} />}
              {view === "ideas" && <Ideas {...viewProps} />}
              {view === "methodologies" && <Methodologies />}
              {view === "overview" && <Overview {...viewProps} />}{" "}
              {view === "projects" && <Projects {...viewProps} />}{" "}
              {view === "tasks" && <Tasks {...viewProps} />}{" "}
              {view === "clients" && <Clients {...viewProps} />}{" "}
              {view === "finance" && <Finance {...viewProps} />}{" "}
              {view === "commercial" && <Commercial {...viewProps} />}{" "}
              {view === "alerts" && <Alerts {...viewProps} />}{" "}
              {view === "history" && <HistoryView {...viewProps} />}{" "}
              {view === "settings" && <SettingsView {...viewProps} />}
            </>
          )}
        </main>
        <footer className="app-footer">
          <span>
            Grupo Pomar · Clareza para decidir. Estrutura para crescer.
          </span>
          <span>Central Operacional · v0.4</span>
        </footer>
      </div>
      {modal?.kind === "deliveryProject" ? (
        <DeliveryProject
          projectId={modal.projectId}
          today={today}
          open={open}
          onClose={() => setModal(null)}
          onResults={() => {
            setModal(null);
            navigate("results");
          }}
        />
      ) : modal &&
        (modal.kind === "deliveryPlan" ||
          modal.kind === "deliveryTask" ||
          modal.kind === "deliveryRecurrence" ||
          modal.kind === "deliveryPlanStatus") ? (
        <DeliveryEditor
          modal={modal}
          key={JSON.stringify(modal)}
          onClose={() => {
            const projectId =
              modal.kind === "deliveryPlan"
                ? modal.projectId
                : modal.kind === "deliveryTask"
                  ? state.tasks.find((task) => task.id === modal.id)?.projectId
                  : state.deliveryPlans.find((plan) => plan.id === modal.planId)
                      ?.projectId;
            setModal(projectId ? { kind: "deliveryProject", projectId } : null);
          }}
        />
      ) : modal?.kind === "idea" ? (
        <IdeaEditor id={modal.id} onClose={() => setModal(null)} />
      ) : modal?.kind === "meeting" ? (
        <MeetingEditor
          id={modal.id}
          day={modal.day}
          onClose={() => setModal(null)}
        />
      ) : modal?.kind === "projectMedia" ? (
        mediaProject && (
          <ProjectMediaDialog
            projectId={mediaProject.id}
            projectName={mediaProject.name}
            canInvite={
              !mediaProject.removedAt &&
              !!mediaProject.clientId &&
              mediaProject.status !== "cancelled"
            }
            onClose={() =>
              setModal({ kind: "projectDetail", id: mediaProject.id })
            }
          />
        )
      ) : modal?.kind === "search" ? (
        <GlobalSearch open={open} onClose={() => setModal(null)} />
      ) : modal &&
        (modal.kind === "projectDetail" || modal.kind === "clientDetail") ? (
        <EntityDetails
          modal={modal}
          open={open}
          onClose={() => setModal(null)}
          today={today}
          hiddenValues={hiddenValues}
        />
      ) : modal && modal.kind !== "import" ? (
        <EntityModal
          modal={modal}
          onClose={() =>
            setModal(
              modal.kind === "client" && modal.termAction && modal.id
                ? { kind: "clientDetail", id: modal.id }
                : null,
            )
          }
        />
      ) : null}
      <nav
        className="mobile-bottom-navigation"
        aria-label="Atalhos da operação no celular"
      >
        {(
          [
            { id: "overview", label: "Início", icon: LayoutDashboard },
            { id: "tasks", label: "Tarefas", icon: ListTodo },
            { id: "collections", label: "Cobranças", icon: CreditCard },
            { id: "goals", label: "Metas", icon: Target },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={view === item.id ? "page" : undefined}
              onClick={() => navigate(item.id)}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-label="Abrir todas as áreas"
          aria-controls="workspace-sidebar"
          aria-expanded={mobile}
          onClick={() => setMobile(true)}
        >
          <Menu size={20} />
          <span>Menu</span>
        </button>
      </nav>
      {notice && (
        <div
          className={`toast ${noticeKind === "error" ? "toast-error" : ""}`}
          role="status"
        >
          <span>
            {noticeKind === "error" ? (
              <AlertCircle size={17} />
            ) : (
              <Check size={17} />
            )}
          </span>
          <p>{notice}</p>
          <IconButton label="Fechar aviso" onClick={dismissNotice}>
            <X size={15} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
export default function AppShell({
  mode,
  initialView,
  sessionPolicy,
}: {
  mode: "local" | "cloud";
  initialView?: View;
  sessionPolicy?: SessionPolicy;
}) {
  return (
    <SessionBoundary mode={mode} sessionPolicy={sessionPolicy}>
      <WorkspaceProvider mode={mode} sessionPolicy={sessionPolicy}>
        <NotificationProvider>
          <Shell initialView={initialView} />
        </NotificationProvider>
      </WorkspaceProvider>
    </SessionBoundary>
  );
}
