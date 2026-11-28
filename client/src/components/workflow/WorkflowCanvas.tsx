import { CONNECTOR_LABELS, NODE_META } from "@shared/domain";
import type { WorkflowEdge, WorkflowNode, WorkflowNodeType } from "../../../../drizzle/schema";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { AlertTriangle, GitBranch, Play, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { useMemo } from "react";

const ICONS: Record<WorkflowNodeType, typeof Play> = {
  trigger: Play,
  condition: GitBranch,
  ai: Sparkles,
  action: Zap,
  approval: ShieldCheck,
  failure: AlertTriangle,
};

const TONE_CLASS: Record<WorkflowNodeType, { border: string; chip: string; text: string }> = {
  trigger: { border: "border-clay/45", chip: "bg-clay-soft text-clay-dark", text: "text-clay" },
  condition: { border: "border-line-strong", chip: "bg-paper-3 text-ink-soft", text: "text-ink-soft" },
  ai: { border: "border-sage/40", chip: "bg-sage-soft text-sage", text: "text-sage" },
  action: { border: "border-ink/25", chip: "bg-ink text-paper", text: "text-ink" },
  approval: { border: "border-gold/40", chip: "bg-gold-soft text-gold", text: "text-gold" },
  failure: { border: "border-rust/35", chip: "bg-rust-soft text-rust", text: "text-rust" },
};

export type CanvasNodeData = {
  label: string;
  description?: string;
  type: WorkflowNodeType;
  connector?: string;
  runStatus?: "success" | "failed" | "waiting" | "skipped" | "needs_connection";
};

function NodeCard({ data, selected }: NodeProps<Node<CanvasNodeData>>) {
  const Icon = ICONS[data.type] ?? Zap;
  const tone = TONE_CLASS[data.type] ?? TONE_CLASS.action;
  const meta = NODE_META[data.type];
  return (
    <div
      className={`w-[220px] rounded-lg border bg-paper-2 px-3.5 py-3 shadow-[0_1px_0_rgba(34,29,25,0.04)] transition-shadow ${tone.border} ${
        selected ? "ring-2 ring-clay/40" : ""
      }`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wider ${tone.chip}`}>
          <Icon className="h-2.5 w-2.5" /> {meta?.label ?? data.type}
        </span>
        {data.runStatus && (
          <span
            className={`h-2 w-2 rounded-full ${
              data.runStatus === "success"
                ? "bg-sage"
                : data.runStatus === "waiting"
                  ? "bg-gold"
                  : data.runStatus === "skipped"
                    ? "bg-line-strong"
                    : "bg-rust"
            }`}
          />
        )}
      </div>
      <p className="mt-2 text-[0.8125rem] font-semibold leading-snug text-ink">{data.label}</p>
      {data.description && <p className="mt-1 line-clamp-2 text-[0.6875rem] leading-relaxed text-ink-soft">{data.description}</p>}
      {data.connector && data.connector !== "in_app" && (
        <p className={`mt-2 text-[0.625rem] font-semibold uppercase tracking-wider ${tone.text}`}>
          needs {CONNECTOR_LABELS[data.connector] ?? data.connector}
        </p>
      )}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

const nodeTypes = { local: NodeCard };

export function toFlowNodes(nodes: WorkflowNode[], runStatuses?: Record<string, CanvasNodeData["runStatus"]>): Node<CanvasNodeData>[] {
  return nodes.map(node => ({
    id: node.id,
    type: "local",
    position: node.position,
    data: {
      type: node.type,
      label: node.data.label,
      description: node.data.description,
      connector: node.data.connector,
      runStatus: runStatuses?.[node.id],
    },
  }));
}

export function toFlowEdges(edges: WorkflowEdge[]): Edge[] {
  return edges.map(edge => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    label: edge.label,
    animated: false,
    markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: edge.kind === "failure" ? "#9c3b2e" : "#cfc3b1" },
    style: {
      stroke: edge.kind === "failure" ? "#c99a90" : undefined,
      strokeDasharray: edge.kind === "failure" ? "4 3" : undefined,
    },
    labelStyle: { fontSize: 10, fill: edge.kind === "failure" ? "#9c3b2e" : "#8c8279" },
    labelBgStyle: { fill: "#f7f3ec", fillOpacity: 0.9 },
  }));
}

export function WorkflowCanvas({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onSelect,
  readOnly = false,
}: {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  onNodesChange?: (nodes: WorkflowNode[]) => void;
  onEdgesChange?: (edges: WorkflowEdge[]) => void;
  onConnect?: (edge: WorkflowEdge) => void;
  onSelect?: (nodeId: string | null) => void;
  readOnly?: boolean;
}) {
  const flowNodes = useMemo(() => toFlowNodes(nodes), [nodes]);
  const flowEdges = useMemo(() => toFlowEdges(edges), [edges]);

  return (
    <div className="flow-canvas h-[520px] w-full overflow-hidden rounded-lg border border-line bg-paper-3/40">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        edgesFocusable={!readOnly}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
        onNodesChange={changes => {
          if (readOnly || !onNodesChange) return;
          let next = nodes.map(n => ({ ...n }));
          for (const change of changes) {
            if (change.type === "position" && change.position) {
              next = next.map(n => (n.id === change.id ? { ...n, position: change.position! } : n));
            }
            if (change.type === "remove") {
              next = next.filter(n => n.id !== change.id);
            }
          }
          onNodesChange(next);
        }}
        onEdgesChange={changes => {
          if (readOnly || !onEdgesChange) return;
          const list = (Array.isArray(changes) ? changes : [changes]) as { type: string; id: string }[];
          const removed = new Set(list.filter(c => c.type === "remove").map(c => c.id));
          if (removed.size > 0) onEdgesChange(edges.filter(e => !removed.has(e.id)));
        }}
        onConnect={connection => {
          if (readOnly || !onConnect || !connection.source || !connection.target) return;
          onConnect({
            id: `e${Date.now()}`,
            source: connection.source,
            target: connection.target,
            kind: "default",
          });
        }}
        onNodeClick={(_event, node) => onSelect?.(node.id)}
        onPaneClick={() => onSelect?.(null)}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#d8cdbd" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
