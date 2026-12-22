import type { Node } from "@xyflow/react";
import { z } from "zod";
import { mindMap } from "./contracts";

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);
const colors = z.object({ backgroundColor: hexColor, borderColor: hexColor, color: hexColor });
const nodeData = z.object({
  label: z.string().min(1).max(115),
  level: z.enum(["root", "branch", "leaf"]),
  colors,
});
const flowMap = z.object({
  title: z.string().min(1).max(100),
  nodes: z.array(z.object({
    id: z.string(), type: z.literal("idea"), data: nodeData,
    position: z.object({ x: z.number(), y: z.number() }),
  })).min(2).max(43),
  edges: z.array(z.object({
    id: z.string(), source: z.string(), target: z.string(), type: z.literal("smoothstep"),
    style: z.object({ stroke: hexColor, strokeWidth: z.number().min(1).max(3) }),
  })).min(1).max(42),
});

export type MapNode = Node<z.infer<typeof nodeData>, "idea">;
export type FlowMap = z.infer<typeof flowMap>;

const palette = [
  { backgroundColor: "#f4eefc", borderColor: "#9275c6", color: "#3a2864" },
  { backgroundColor: "#e5f6f2", borderColor: "#488e80", color: "#164e45" },
  { backgroundColor: "#fff2df", borderColor: "#b57b37", color: "#653d18" },
  { backgroundColor: "#eaf1ff", borderColor: "#6287ca", color: "#234477" },
  { backgroundColor: "#fcecf1", borderColor: "#b96a8b", color: "#712d4c" },
] as const;
const rootColors = { backgroundColor: "#673dc3", borderColor: "#673dc3", color: "#ffffff" };

export function layoutMindMap(map: z.infer<typeof mindMap>): FlowMap {
  const nodes: FlowMap["nodes"] = [];
  const edges: FlowMap["edges"] = [];
  const rowHeight = 120;
  const branchGap = 30;
  let top = 0;
  for (const [index, branch] of map.branches.entries()) {
    const id = `branch-${index}`;
    const branchColors = palette[index % palette.length];
    const height = Math.max(branch.children.length, 1) * rowHeight;
    nodes.push({ id, type: "idea", position: { x: 300, y: top + (height - rowHeight) / 2 },
      data: { label: branch.label, level: "branch", colors: branchColors } });
    edges.push({ id: `root-${id}`, source: "root", target: id, type: "smoothstep",
      style: { stroke: branchColors.borderColor, strokeWidth: 2 } });
    branch.children.forEach((label, child) => {
      const leaf = `${id}-${child}`;
      nodes.push({ id: leaf, type: "idea", position: { x: 600, y: top + child * rowHeight },
        data: { label, level: "leaf", colors: { ...branchColors, backgroundColor: "#ffffff" } } });
      edges.push({ id: `edge-${leaf}`, source: id, target: leaf, type: "smoothstep",
        style: { stroke: branchColors.borderColor, strokeWidth: 1.5 } });
    });
    top += height + branchGap;
  }
  nodes.unshift({ id: "root", type: "idea", position: { x: 0, y: (top - branchGap - rowHeight) / 2 },
    data: { label: map.title, level: "root", colors: rootColors } });
  return { title: map.title, nodes, edges };
}

export function readMindMap(payload: unknown): FlowMap | null {
  const current = flowMap.safeParse(payload);
  if (current.success) return current.data;
  const previous = mindMap.safeParse(payload);
  return previous.success ? layoutMindMap(previous.data) : null;
}
