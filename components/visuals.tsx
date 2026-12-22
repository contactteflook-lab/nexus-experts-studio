"use client";

import { Background, Controls, Handle, Position, ReactFlow, useEdgesState, useNodesState, type NodeProps } from "@xyflow/react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { z } from "zod";
import type { graph } from "@/lib/contracts";
import type { FlowMap, MapNode } from "@/lib/mindmap";
import "@xyflow/react/dist/style.css";

function Idea({ data }: NodeProps<MapNode>) {
  return <div className="idea" style={data.colors} dir="auto">
    {data.level !== "root" && <Handle type="target" position={Position.Left} />}
    {data.label}
    {data.level !== "leaf" && <Handle type="source" position={Position.Right} />}
  </div>;
}

const nodeTypes = { idea: Idea };

export function MindMapView({ map }: { map: FlowMap }) {
  const [nodes, , onNodesChange] = useNodesState<MapNode>(map.nodes);
  const [edges, , onEdgesChange] = useEdgesState(map.edges);
  const labels = new Map(map.nodes.map(({ id, data }) => [id, data.label]));
  return <section className="visual-card" aria-label={map.title}>
    <h3>{map.title}</h3>
    <p className="visual-hint">Drag to move ideas, pan the canvas, or pinch to zoom.</p>
    <div className="map-canvas">
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange} fitView fitViewOptions={{ padding: 0.15 }}
        minZoom={0.08} maxZoom={2.6} nodesConnectable={false} panOnDrag zoomOnPinch zoomOnScroll
        deleteKeyCode={null} preventScrolling>
        <Background color="#d3c9ed" gap={22} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
    <details className="map-outline"><summary>View outline</summary>
      <ul>{map.nodes.filter(({ data }) => data.level === "branch").map(({ id, data }) => {
        const children = map.edges.filter(({ source }) => source === id);
        return <li key={id} dir="auto">{data.label}
          {children.length > 0 && <ul>{children.map(({ target }) => <li key={target} dir="auto">{labels.get(target)}</li>)}</ul>}
        </li>;
      })}</ul>
    </details>
  </section>;
}

export function GraphView({ data }: { data: z.infer<typeof graph> }) {
  const Chart = data.kind === "line" ? LineChart : BarChart;
  return <section className="visual-card" aria-label={data.title}>
    <h3>{data.title}</h3>
    {data.unit && <p className="visual-hint">{data.unit}</p>}
    <ResponsiveContainer width="100%" height={280}>
      <Chart data={data.points} margin={{ top: 15, right: 18, bottom: 10, left: 5 }} accessibilityLayer>
        <CartesianGrid stroke="#ede8f5" vertical={false} />
        <XAxis dataKey="label" minTickGap={26} tick={{ fill: "#5f5570", fontSize: 11 }} />
        <YAxis width={60} tick={{ fill: "#5f5570", fontSize: 11 }} />
        <Tooltip />
        {data.kind === "line" ? <Line dataKey="value" name={data.unit || data.title} stroke="#6741c6" strokeWidth={2.5} />
          : <Bar dataKey="value" name={data.unit || data.title} fill="#7955d3" radius={[5, 5, 0, 0]} />}
      </Chart>
    </ResponsiveContainer>
    <details className="map-outline"><summary>View data</summary><table><tbody>
      {data.points.map(({ label, value }, index) => <tr key={index}><th scope="row">{label}</th><td>{value}</td></tr>)}
    </tbody></table></details>
  </section>;
}
