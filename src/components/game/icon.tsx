import { createElement } from 'react';
import { Route, SlidersHorizontal, CircleHelp, Save, Blocks, CarFront, MousePointer2, Spline, Waypoints, RotateCw, House, TrafficCone, Eraser, MoveHorizontal, Sparkles, Bike, Truck, Scan, ShieldCheck, Undo2, FolderOpen, Sun, Moon, Focus, Layers2, Plus, Minus, Navigation2, Pause, Play, Clock3, Mouse, Activity, X, ArrowUpRight } from 'lucide';

const icons = {
  'route': Route,
  'sliders-horizontal': SlidersHorizontal,
  'circle-help': CircleHelp,
  'save': Save,
  'blocks': Blocks,
  'car-front': CarFront,
  'mouse-pointer-2': MousePointer2,
  'spline': Spline,
  'waypoints': Waypoints,
  'rotate-cw': RotateCw,
  'house': House,
  'traffic-cone': TrafficCone,
  'eraser': Eraser,
  'move-horizontal': MoveHorizontal,
  'sparkles': Sparkles,
  'bike': Bike,
  'truck': Truck,
  'scan': Scan,
  'shield-check': ShieldCheck,
  'undo-2': Undo2,
  'folder-open': FolderOpen,
  'sun': Sun,
  'moon': Moon,
  'focus': Focus,
  'layers-2': Layers2,
  'plus': Plus,
  'minus': Minus,
  'navigation-2': Navigation2,
  'pause': Pause,
  'play': Play,
  'clock-3': Clock3,
  'mouse': Mouse,
  'activity': Activity,
  'x': X,
  'arrow-up-right': ArrowUpRight,
};
const reactAttributes = (attributes: Record<string, string | number>) => Object.fromEntries(
  Object.entries(attributes).map(([name, value]) => [name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), value]),
);

export function Icon({ name }: { name: string; }) {
  const node = icons[name as keyof typeof icons];
  if (!node) return null;
  return createElement('svg', { ...reactAttributes(node[1]), className: `lucide lucide-${name}`, 'aria-hidden': true },
    node[2]?.map(([tag, attributes], index) => createElement(tag, { ...reactAttributes(attributes), key: index })),
  );
}
