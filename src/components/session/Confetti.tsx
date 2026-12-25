const COLORS = ["var(--accent)", "var(--good)", "var(--warn)", "var(--bad)", "var(--text)"];
const PIECES = 28;

/**
 * A short burst of confetti for the end of a session. The pieces are laid out
 * from their index, so the server and the browser draw the same thing.
 * Hidden when the system asks for reduced motion.
 */
export function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-0 overflow-visible">
      {Array.from({ length: PIECES }, (_, index) => (
        <span
          key={index}
          className="confetti-piece"
          style={
            {
              left: `${(index * 37 + 11) % 100}%`,
              background: COLORS[index % COLORS.length],
              animationDelay: `${(index % 9) * 0.07}s`,
              "--drift": `${((index * 53) % 140) - 70}px`,
              "--spin": `${240 + ((index * 97) % 480)}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
