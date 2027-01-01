import { barsOf } from '@/platform/assets/code39';

/** The tag as a barcode that any scanner reads. It is drawn here, so nothing leaves the school. */
export function Barcode({ text, label }: { text: string; label: string }) {
  const code = barsOf(text);
  if (!code) return null;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`-10 0 ${code.width + 20} 40`}
      preserveAspectRatio="none"
      // A scanner needs dark bars on white, whatever the colours of the school are.
      className="text-black h-12 w-full bg-white"
      shapeRendering="crispEdges"
    >
      {code.bars.map(({ x, width }) => (
        <rect key={x} x={x} y={0} width={width} height={40} fill="currentColor" />
      ))}
    </svg>
  );
}
